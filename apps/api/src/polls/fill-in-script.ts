/**
 * The fill-in page's script: marks the answer, checks it and sends it. Plain
 * browser JavaScript in a string, since the page is served whole by the API
 * with no build step of its own. Text goes in with `textContent`, never HTML.
 */
export const FILL_IN_SCRIPT = `
(() => {
  const data = JSON.parse(document.getElementById('data').textContent);
  const status = document.getElementById('status');
  const say = (text, error) => {
    status.textContent = text;
    status.classList.toggle('error', !!error);
  };
  const send = async (answer) => {
    say('Saving…');
    let res;
    try {
      res = await fetch(location.pathname.replace(/\\/+$/, '') + '/answer', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(answer),
      });
    } catch {
      say('That didn’t send. Check your connection and try again.', true);
      return false;
    }
    if (res.ok) {
      say(data.savedLine);
      return true;
    }
    const body = await res.json().catch(() => ({}));
    say(
      res.status === 429
        ? 'Too many tries. Wait a moment and try again.'
        : res.status < 500 && body.message
          ? body.message
          : 'That didn’t save. Try again.',
      true,
    );
    return false;
  };

  if (data.kind === 'CONFIRM') {
    const choices = [...document.querySelectorAll('.choice')];
    for (const choice of choices) {
      choice.addEventListener('click', async () => {
        for (const c of choices) c.disabled = true;
        if (await send({ available: choice.dataset.available === 'true' })) {
          for (const c of choices) c.setAttribute('aria-pressed', String(c === choice));
        }
        for (const c of choices) c.disabled = false;
      });
    }
    return;
  }

  // day -> its times; a day that isn't a key is "not available".
  const free = new Map(data.days.map((d) => [d.day, d.slots.map((s) => ({ ...s }))]));
  const buttons = [...document.querySelectorAll('.day')];
  const slots = document.getElementById('slots');
  const save = document.getElementById('save');
  let checked = false;
  let saved = data.answered;

  const el = (tag, props, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };
  const done = (s) => s.start !== null && s.end !== null && s.end > s.start;
  const picker = (label, value, min, max, onChange) => {
    const select = el('select', { ariaLabel: label }, new Option(label, ''));
    for (const [minute, text] of data.times) {
      if (minute >= min && minute <= max) select.append(new Option(text, minute));
    }
    select.value = value === null ? '' : String(value);
    select.addEventListener('change', () => {
      onChange(select.value === '' ? null : Number(select.value));
      changed();
    });
    return select;
  };

  const drawSlots = () => {
    slots.replaceChildren();
    if (!data.findTime) return;
    for (const day of [...free.keys()].sort()) {
      const list = free.get(day);
      const group = el('fieldset', { className: 'slots' }, el('legend', { textContent: data.labels[day] }));
      list.forEach((slot, i) => {
        const remove = el('button', { type: 'button', textContent: '×', ariaLabel: 'Remove this time', disabled: list.length === 1 });
        remove.addEventListener('click', () => { list.splice(i, 1); changed(); });
        group.append(
          el(
            'div',
            { className: 'slot' + (checked && !done(slot) ? ' bad' : '') },
            picker('From', slot.start, 0, 1410, (v) => {
              slot.start = v;
              if (v !== null && slot.end !== null && slot.end <= v) slot.end = null;
            }),
            el('span', { textContent: 'to' }),
            picker('To', slot.end, (slot.start ?? 0) + 30, 1440, (v) => { slot.end = v; }),
            remove,
          ),
        );
      });
      const more = el('div', { className: 'more' });
      const add = el('button', { type: 'button', textContent: 'Add a time' });
      add.addEventListener('click', () => { list.push({ start: null, end: null }); changed(); });
      more.append(add);
      if (free.size > 1) {
        const copy = el('button', { type: 'button', textContent: 'Copy to all free days' });
        copy.addEventListener('click', () => {
          for (const d of free.keys()) free.set(d, list.map((s) => ({ ...s })));
          changed();
        });
        more.append(copy);
      }
      group.append(more);
      slots.append(group);
    }
  };
  const draw = () => {
    for (const b of buttons) b.setAttribute('aria-pressed', String(free.has(b.dataset.day)));
    save.textContent = free.size === 0 ? 'I’m not free any of these days' : saved ? 'Save changes' : 'Save';
    drawSlots();
  };
  const changed = () => {
    say('');
    draw();
  };

  for (const b of buttons) {
    b.addEventListener('click', () => {
      const day = b.dataset.day;
      if (free.has(day)) free.delete(day);
      else free.set(day, data.findTime ? [{ start: null, end: null }] : []);
      changed();
    });
  }
  save.addEventListener('click', async () => {
    const days = [...free.keys()].sort().map((day) => ({ day, slots: free.get(day) }));
    const unfinished = data.findTime && days.find((d) => !d.slots.every(done));
    if (unfinished) {
      checked = true;
      draw();
      say('Add a start and end to every time on ' + data.labels[unfinished.day] + ', or untap the day.', true);
      document.querySelector('.bad select')?.focus();
      return;
    }
    save.disabled = true;
    if (await send({ days })) {
      saved = true;
      checked = false;
      draw();
    }
    save.disabled = false;
  });
  draw();
})();
`;
