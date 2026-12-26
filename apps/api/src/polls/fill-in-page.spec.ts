import { renderFillInPage, type PageContext } from './fill-in-page.js';
import { previewPng, previewSvg } from './fill-in-preview.js';
import type { FillInPlace } from './polls.service.js';

const place = (poll: Partial<FillInPlace['poll']> = {}): FillInPlace => ({
  name: 'Sam <b>',
  answeredAt: null,
  available: null,
  days: null,
  board: { name: 'Salt & "Pine"', theme: {} },
  poll: {
    id: 'p1',
    boardId: 'b1',
    kind: 'CONFIRM',
    eventType: 'SHOW',
    title: '</script><script>alert(1)</script>',
    description: null,
    location: null,
    address: null,
    days: ['2026-12-10'],
    startMinute: 1140,
    endMinute: null,
    findTime: false,
    closedAt: null,
    eventId: null,
    forEventId: null,
    nudgedAt: null,
    createdAt: '2026-12-05T20:00:00Z',
    createdBy: { id: 'admin', displayName: 'Ana Admin' },
    invitees: [
      {
        userId: 'm1',
        fillIn: false,
        displayName: 'Mo Member',
        avatarUrl: null,
        answeredAt: null,
        available: null,
        days: null,
      },
    ],
    ...poll,
  },
});
const ctx: PageContext = { nonce: 'n0nce', url: 'https://api.test/a/tok' };

describe('the fill-in page', () => {
  it('carries the preview tags with absolute addresses', () => {
    const html = renderFillInPage(place(), ctx);
    expect(html).toContain(
      'property="og:image" content="https://api.test/a/tok/preview.png"',
    );
    expect(html).toContain('Are you available on December 10 at 7 PM?');
  });

  it('escapes what people typed', () => {
    const html = renderFillInPage(place(), ctx);
    expect(html).not.toContain('<script>alert');
    expect(html).not.toContain('Sam <b>');
    expect(html).toContain('Salt &amp; &quot;Pine&quot;');
  });

  it('says nothing about the band’s own people', () => {
    const html = renderFillInPage(place(), ctx);
    expect(html).not.toContain('Mo Member');
    expect(html).not.toContain('Ana Admin');
  });

  it('has no form once the poll is closed', () => {
    const html = renderFillInPage(
      place({ closedAt: '2026-12-06T00:00:00Z' }),
      ctx,
    );
    expect(html).toContain('This poll is closed');
    expect(html).not.toContain('data-available');
  });
});

describe('the link preview', () => {
  it('is a PNG', async () => {
    const png = await previewPng(place());
    expect(png.subarray(1, 4).toString()).toBe('PNG');
  });

  it('leaves out a band name its font can’t draw', () => {
    const named = place();
    named.board.name = 'バンド';
    expect(previewSvg(named)).not.toContain('バンド');
  });
});
