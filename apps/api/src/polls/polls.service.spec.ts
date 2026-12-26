import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { PollsService, cleanDays } from './polls.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';

const user = (id: string) => ({
  id,
  displayName: id.toUpperCase(),
  avatarUrl: null,
});

function pollRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'p1',
    boardId: 'b1',
    kind: 'CONFIRM',
    eventType: 'REHEARSAL',
    title: null,
    description: null,
    location: null,
    address: null,
    days: ['2026-12-10'],
    startMinute: 1140,
    endMinute: null,
    findTime: false,
    closedAt: null,
    eventId: null,
    nudgedAt: null,
    completedAt: null,
    createdById: 'admin',
    createdAt: new Date('2026-12-05T20:00:00Z'),
    updatedAt: new Date('2026-12-05T20:00:00Z'),
    createdBy: { id: 'admin', displayName: 'ADMIN' },
    invitees: [
      {
        id: 'i0',
        userId: 'admin',
        answeredAt: new Date(),
        available: true,
        days: null,
        user: user('admin'),
      },
      {
        id: 'i1',
        userId: 'm1',
        answeredAt: null,
        available: null,
        days: null,
        user: user('m1'),
      },
    ],
    ...overrides,
  };
}

const fillIn = (overrides: Record<string, unknown> = {}) => ({
  id: 'f1',
  userId: null,
  fillInName: 'Sam',
  fillInToken: 'secret-token',
  answeredAt: null,
  available: null,
  days: null,
  user: null,
  ...overrides,
});

describe('PollsService', () => {
  const prisma = {
    membership: { findMany: vi.fn() },
    availabilityPoll: {
      create: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    pollInvitee: {
      update: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
      findUnique: vi.fn(),
    },
    mentionNotification: { createMany: vi.fn() },
    notificationDelivery: { createMany: vi.fn() },
    event: { findFirst: vi.fn() },
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation((fn: (tx: unknown) => unknown) =>
    fn(prisma),
  );
  const service = new PollsService(
    prisma as unknown as PrismaService,
    new NotificationsService(prisma as unknown as PrismaService),
  );

  const queued = () =>
    (
      prisma.notificationDelivery.createMany.mock.calls.at(-1)?.[0] as {
        data: {
          userId: string;
          template: string;
          payload: Record<string, unknown>;
        }[];
      }
    ).data;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.membership.findMany.mockResolvedValue([
      { userId: 'admin', user: { displayName: 'Ana' } },
      { userId: 'm1', user: { displayName: 'Mo' } },
    ]);
  });

  describe('create', () => {
    it('asks everyone picked, adds the admin, and pushes the question to the others', async () => {
      prisma.availabilityPoll.create.mockResolvedValue(pollRow());
      await service.create(
        'b1',
        {
          kind: 'CONFIRM',
          eventType: 'REHEARSAL',
          day: '2026-12-10',
          startMinute: 1140,
          inviteeIds: ['m1'],
        },
        'admin',
      );
      const { data } = prisma.availabilityPoll.create.mock.calls[0][0] as {
        data: { invitees: { create: unknown[] } };
      };
      expect(data.invitees.create).toEqual([
        { userId: 'admin', available: true, answeredAt: expect.any(Date) },
        { userId: 'm1' },
      ]);
      expect(queued()).toEqual([
        expect.objectContaining({
          userId: 'm1',
          template: 'poll-created',
          payload: expect.objectContaining({
            pollId: 'p1',
            question: 'Are you available on December 10 at 7 PM?',
            pollTitle: 'Rehearsal availability',
          }),
        }),
      ]);
      const inbox = prisma.mentionNotification.createMany.mock.calls[0][0] as {
        data: unknown[];
      };
      expect(inbox.data).toEqual([
        expect.objectContaining({ userId: 'm1', kind: 'POLL', pollId: 'p1' }),
      ]);
    });

    it('refuses someone who is not in the band', async () => {
      await expect(
        service.create(
          'b1',
          {
            kind: 'CONFIRM',
            eventType: 'SHOW',
            day: '2026-12-10',
            inviteeIds: ['stranger'],
          },
          'admin',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('answer', () => {
    it('tells the admins once the last person answers', async () => {
      const answeredAll = pollRow({
        invitees: [
          {
            id: 'i0',
            userId: 'admin',
            answeredAt: new Date(),
            available: true,
            days: null,
            user: user('admin'),
          },
          {
            id: 'i1',
            userId: 'm1',
            answeredAt: new Date(),
            available: false,
            days: null,
            user: user('m1'),
          },
        ],
      });
      prisma.availabilityPoll.findFirst
        .mockResolvedValueOnce(pollRow())
        .mockResolvedValueOnce(answeredAll);
      prisma.availabilityPoll.updateMany.mockResolvedValue({ count: 1 });
      prisma.membership.findMany.mockResolvedValue([{ userId: 'admin' }]);

      await service.answer('b1', 'p1', { available: false }, 'm1');

      expect(prisma.pollInvitee.update).toHaveBeenCalledWith({
        where: { id: 'i1' },
        data: { available: false, answeredAt: expect.any(Date) },
      });
      expect(queued()).toEqual([
        expect.objectContaining({ userId: 'admin', template: 'poll-complete' }),
      ]);
    });

    it('does not tell them again when it was already complete', async () => {
      prisma.availabilityPoll.findFirst
        .mockResolvedValueOnce(pollRow())
        .mockResolvedValueOnce(pollRow({ completedAt: new Date() }));
      await service.answer('b1', 'p1', { available: true }, 'm1');
      expect(prisma.notificationDelivery.createMany).not.toHaveBeenCalled();
    });

    it('turns away someone who was not asked, and a closed poll', async () => {
      prisma.availabilityPoll.findFirst.mockResolvedValueOnce(pollRow());
      await expect(
        service.answer('b1', 'p1', { available: true }, 'm2'),
      ).rejects.toBeInstanceOf(ForbiddenException);
      prisma.availabilityPoll.findFirst.mockResolvedValueOnce(
        pollRow({ closedAt: new Date() }),
      );
      await expect(
        service.answer('b1', 'p1', { available: true }, 'm1'),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('fill-ins', () => {
    const [admin, member] = pollRow().invitees;
    const withFillIn = (overrides: Record<string, unknown> = {}) =>
      pollRow({
        invitees: [
          admin,
          { ...member, answeredAt: new Date(), available: true },
          fillIn(overrides),
        ],
      });

    it('asks them on a new poll by name, with a token and no notification', async () => {
      prisma.availabilityPoll.create.mockResolvedValue(pollRow());
      await service.create(
        'b1',
        {
          kind: 'CONFIRM',
          eventType: 'SHOW',
          day: '2026-12-10',
          inviteeIds: [],
          fillIns: ['Sam'],
        },
        'admin',
      );
      const { data } = prisma.availabilityPoll.create.mock.calls[0][0] as {
        data: { invitees: { create: unknown[] } };
      };
      expect(data.invitees.create[1]).toEqual({
        fillInName: 'Sam',
        fillInToken: expect.stringMatching(/^[\w-]{24}$/),
      });
      expect(
        prisma.notificationDelivery.createMany.mock.calls.flatMap(
          ([arg]) => (arg as { data: unknown[] }).data,
        ),
      ).toEqual([]);
    });

    it('shows them to the band without their token', async () => {
      prisma.availabilityPoll.findFirst.mockResolvedValue(withFillIn());
      const dto = await service.findOne('b1', 'p1');
      expect(dto.invitees[2]).toMatchObject({
        userId: 'f1',
        fillIn: true,
        displayName: 'Sam',
      });
      expect(JSON.stringify(dto)).not.toContain('secret-token');
    });

    it('saves an answer by token and tells every admin when it was the last', async () => {
      const { invitees, ...poll } = withFillIn();
      prisma.pollInvitee.findUnique.mockResolvedValue({
        ...fillIn(),
        poll: { ...poll, invitees, board: { name: 'Neon', theme: {} } },
      });
      prisma.availabilityPoll.findFirst.mockResolvedValue(
        withFillIn({ answeredAt: new Date(), available: true }),
      );
      prisma.availabilityPoll.updateMany.mockResolvedValue({ count: 1 });
      prisma.membership.findMany.mockResolvedValue([{ userId: 'admin' }]);

      await service.answerAsFillIn('secret-token', { available: true });

      expect(prisma.pollInvitee.update).toHaveBeenCalledWith({
        where: { id: 'f1' },
        data: { available: true, answeredAt: expect.any(Date) },
      });
      expect(queued()).toEqual([
        expect.objectContaining({ userId: 'admin', template: 'poll-complete' }),
      ]);
    });

    it('turns away an unknown token and a closed poll', async () => {
      prisma.pollInvitee.findUnique.mockResolvedValueOnce(null);
      await expect(
        service.answerAsFillIn('nope', { available: true }),
      ).rejects.toBeInstanceOf(NotFoundException);
      prisma.pollInvitee.findUnique.mockResolvedValueOnce({
        ...fillIn(),
        poll: { ...withFillIn(), closedAt: new Date() },
      });
      await expect(
        service.answerAsFillIn('secret-token', { available: true }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.pollInvitee.update).not.toHaveBeenCalled();
    });

    it('adds one later and starts "everyone answered" over', async () => {
      prisma.availabilityPoll.findFirst.mockResolvedValue(
        pollRow({ completedAt: new Date() }),
      );
      prisma.pollInvitee.create.mockResolvedValue(fillIn());
      expect(await service.addFillIn('b1', 'p1', 'Sam')).toEqual({
        inviteeId: 'f1',
        name: 'Sam',
        path: '/a/secret-token',
      });
      expect(prisma.availabilityPoll.update).toHaveBeenCalledWith({
        where: { id: 'p1' },
        data: { completedAt: null },
      });
    });

    it('never removes a bandmate through the fill-in route', async () => {
      prisma.availabilityPoll.findFirst.mockResolvedValue(withFillIn());
      await expect(
        service.removeFillIn('b1', 'p1', 'i1'),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.pollInvitee.delete).not.toHaveBeenCalled();
    });

    it('has nobody to nudge when only a fill-in is left', async () => {
      prisma.availabilityPoll.findFirst.mockResolvedValue(withFillIn());
      await expect(service.nudge('b1', 'p1', 'admin')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });

  describe('nudge', () => {
    it('pings only the people still to answer', async () => {
      prisma.availabilityPoll.findFirst.mockResolvedValue(pollRow());
      const result = await service.nudge('b1', 'p1', 'admin');
      expect(result).toEqual({ nudged: 1 });
      expect(queued()).toEqual([
        expect.objectContaining({ userId: 'm1', template: 'poll-nudge' }),
      ]);
    });

    it('waits an hour between nudges', async () => {
      prisma.availabilityPoll.findFirst.mockResolvedValue(
        pollRow({ nudgedAt: new Date(Date.now() - 10 * 60_000) }),
      );
      await expect(service.nudge('b1', 'p1', 'admin')).rejects.toBeInstanceOf(
        HttpException,
      );
    });
  });
});

describe('cleanDays', () => {
  const poll = { days: ['2026-12-10', '2026-12-11'], findTime: true };

  it('merges slots and sorts days', () => {
    expect(
      cleanDays(poll, {
        days: [
          { day: '2026-12-11', slots: [{ start: 600, end: 660 }] },
          {
            day: '2026-12-10',
            slots: [
              { start: 600, end: 720 },
              { start: 690, end: 780 },
            ],
          },
        ],
      }),
    ).toEqual([
      { day: '2026-12-10', slots: [{ start: 600, end: 780 }] },
      { day: '2026-12-11', slots: [{ start: 600, end: 660 }] },
    ]);
  });

  it('refuses a day the poll did not ask about, and a free day with no times', () => {
    expect(() =>
      cleanDays(poll, { days: [{ day: '2026-12-12', slots: [] }] }),
    ).toThrow();
    expect(() =>
      cleanDays(poll, { days: [{ day: '2026-12-10', slots: [] }] }),
    ).toThrow();
  });

  it('drops times when the poll asks days only', () => {
    expect(
      cleanDays(
        { ...poll, findTime: false },
        {
          days: [{ day: '2026-12-10', slots: [{ start: 600, end: 660 }] }],
        },
      ),
    ).toEqual([{ day: '2026-12-10', slots: [] }]);
  });
});
