import { buildWidgetModel, emptyModel, nextMidnights } from './model';
import { sampleInput } from './sample';

// A Tuesday afternoon, local time (the suite runs in America/Los_Angeles).
const NOW = new Date(2026, 10, 24, 14, 0);

describe('buildWidgetModel', () => {
  const model = buildWidgetModel(sampleInput(NOW), NOW);

  it('counts down to the next show that is not cancelled', () => {
    expect(model.nextShow?.title).toBe('Neon Harbor at The Lantern');
    expect(model.nextShow?.countdown).toBe('3');
    expect(model.nextShow?.countdownUnit).toBe('DAYS');
    expect(model.nextShow?.relative).toBe('In 3 days');
    expect(model.nextShow?.place).toBe('Brooklyn, NY');
    expect(model.nextShow?.status).toEqual({ label: 'Confirmed', color: '#2f9e5b' });
    expect(model.laterShows.map((s) => s.venue)).toEqual(['Pier 17 Stage', 'Spin Cycle Records', 'The Velvet Room']);
  });

  it('says TMRW and TODAY instead of 1 and 0 days', () => {
    expect(buildWidgetModel(sampleInput(NOW), new Date(2026, 10, 26, 9)).nextShow?.countdown).toBe('TMRW');
    const day = buildWidgetModel(sampleInput(NOW), new Date(2026, 10, 27, 9)).nextShow;
    expect(day?.countdown).toBe('TODAY');
    expect(day?.countdownUnit).toBe('');
  });

  it('drops cancelled shows', () => {
    const input = sampleInput(NOW);
    input.events[0] = {
      ...input.events[0]!,
      showStatus: { id: 'x', name: 'Cancelled', color: '#000', category: 'CANCELLED' },
    };
    expect(buildWidgetModel(input, NOW).nextShow?.venue).toBe('Pier 17 Stage');
  });

  it('lists my open to-dos, overdue first, and counts them', () => {
    expect(model.todos.open).toBe(7);
    expect(model.todos.overdue).toBe(1);
    expect(model.todos.dueToday).toBe(1);
    expect(model.todos.items[0]).toMatchObject({ title: 'Send stage plot to The Lantern', overdue: true, due: 'Yesterday' });
    expect(model.todos.items[1]).toMatchObject({ due: 'Today', urgent: true });
    expect(model.todos.items.at(-1)?.due).toBeNull();
  });

  it('ignores tasks assigned to someone else or already done', () => {
    const input = sampleInput(NOW);
    input.tasks[0] = { ...input.tasks[0]!, assignees: [] };
    input.tasks[1] = { ...input.tasks[1]!, status: { ...input.tasks[1]!.status, isDone: true } };
    expect(buildWidgetModel(input, NOW).todos.open).toBe(5);
  });

  it('merges band reminders with my own, soonest first, standing notes last', () => {
    expect(model.reminders.map((r) => r.title)).toEqual([
      'Confirm van pickup time',
      'Pay the rehearsal room',
      'Neon Harbor at The Lantern',
      'Load-in at The Lantern',
      'Bring the spare DI box',
    ]);
    expect(model.reminders[0]).toMatchObject({ mine: true, whenShort: expect.stringMatching(/4:00/) });
    expect(model.reminders.at(-1)?.when).toBeNull();
  });

  it('groups the agenda by day', () => {
    expect(model.agenda.map((d) => d.label)).toEqual(['Tomorrow', expect.any(String), expect.any(String), expect.any(String), expect.any(String)]);
    expect(model.agenda[0]?.items[0]).toMatchObject({ kind: 'REHEARSAL', title: 'Full run through' });
  });

  it('picks the nearest focus and works out goal progress', () => {
    expect(model.focus).toEqual({ text: 'Nail the new set for Saturday', periodLabel: 'This week' });
    expect(model.goals[0]).toMatchObject({ done: 7, total: 12, progressLabel: '7 of 12' });
  });

  it('shows the band fund, this month and what the band owes me', () => {
    expect(model.money).toMatchObject({
      bandFund: '$2,487.60',
      bandFundShort: '$2,488',
      owedToMe: '$142.00',
      monthIn: '$1,840.00',
      monthOut: '$612.50',
      monthNet: '$1,227.50',
      monthNetNegative: false,
      monthLabel: 'November',
    });
  });

  it('has no money card without finance access', () => {
    expect(buildWidgetModel({ ...sampleInput(NOW), finance: null }, NOW).money).toBeNull();
  });

  it('writes activity as sentences and links inbox rows to their task', () => {
    expect(model.activity[0]).toMatchObject({ actor: 'Maya Chen', text: 'completed “Book the van”', ago: '12m ago', initials: 'MC' });
    expect(model.inbox.count).toBe(3);
    expect(model.inbox.items[0]?.url).toBe('artistdashboard:///board/sample-board/task/t1');
    expect(model.inbox.items[1]?.url).toBe('artistdashboard:///board/sample-board/w/FINANCES');
  });

  it("links into the build's own scheme", () => {
    const dev = buildWidgetModel(sampleInput(NOW), NOW, 'artistdashboard-dev');
    expect(dev.inbox.items[0]?.url).toBe('artistdashboard-dev:///board/sample-board/task/t1');
    expect(emptyModel('signedOut', NOW, 'artistdashboard-staging').urls.app).toBe('artistdashboard-staging:///');
  });

  it('paints each widget with its hub colour', () => {
    expect(model.slots).toMatchObject({ shows: 'c4', focus: 'c1', goals: 'c2', reminders: 'c3', todos: 'base' });
    expect(model.theme.light.c1.bg).toMatch(/^#[0-9a-f]{6}$/);
    expect(model.theme.dark.canvas).not.toBe(model.theme.light.canvas);
  });

  it('stays JSON-safe', () => {
    expect(JSON.parse(JSON.stringify(model))).toEqual(model);
  });
});

describe('emptyModel', () => {
  it('explains why there is nothing to show', () => {
    const model = emptyModel('signedOut', NOW);
    expect(model.state).toBe('signedOut');
    expect(model.stateMessage).toMatch(/Sign in/);
    expect(model.nextShow).toBeNull();
  });
});

describe('nextMidnights', () => {
  it('returns the start of each following day', () => {
    const [first, second] = nextMidnights(NOW, 2);
    expect(first?.getDate()).toBe(25);
    expect(first?.getHours()).toBe(0);
    expect(second?.getDate()).toBe(26);
  });
});
