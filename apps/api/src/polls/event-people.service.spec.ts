import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { mergePeople } from './event-people.js';
import { EventPeopleService } from './event-people.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { PollsService } from './polls.service.js';

const at = (iso: string) => new Date(iso);
const members = [
  { userId: 'a', displayName: 'Alex Rivera' },
  { userId: 'b', displayName: 'Bo' },
];

describe('mergePeople', () => {
  it('lists the band, then fill-ins from the event and its polls, once each', () => {
    const people = mergePeople(
      members,
      [
        {
          userId: null,
          fillInName: 'Pat',
          available: null,
          statusAt: at('1970-01-01'),
        },
      ],
      [
        {
          userId: null,
          fillInName: ' pat ',
          confirm: true,
          available: null,
          answeredAt: null,
        },
        {
          userId: null,
          fillInName: 'Robin',
          confirm: false,
          available: null,
          answeredAt: null,
        },
      ],
    );
    expect(people.map((p) => [p.name, p.fillIn])).toEqual([
      ['Alex Rivera', false],
      ['Bo', false],
      ['Pat', true],
      ['Robin', true],
    ]);
  });

  it('shows whichever was said last, the event page or a Confirm answer', () => {
    const poll = {
      userId: 'a',
      fillInName: null,
      confirm: true,
      available: false,
      answeredAt: at('2026-12-02'),
    };
    const earlier = [
      {
        userId: 'a',
        fillInName: null,
        available: true,
        statusAt: at('2026-12-01'),
      },
    ];
    const later = [
      {
        userId: 'a',
        fillInName: null,
        available: true,
        statusAt: at('2026-12-03'),
      },
    ];
    expect(mergePeople(members, earlier, [poll])[0].available).toBe(false);
    expect(mergePeople(members, later, [poll])[0].available).toBe(true);
  });

  it('a later clear beats an earlier answer', () => {
    const people = mergePeople(
      members,
      [
        {
          userId: 'a',
          fillInName: null,
          available: null,
          statusAt: at('2026-12-03'),
        },
      ],
      [
        {
          userId: 'a',
          fillInName: null,
          confirm: true,
          available: true,
          answeredAt: at('2026-12-02'),
        },
      ],
    );
    expect(people[0].available).toBeNull();
  });

  it('fill-ins answering by link count, Find answers don’t', () => {
    const people = mergePeople(
      members,
      [],
      [
        {
          userId: null,
          fillInName: 'Pat',
          confirm: true,
          available: true,
          answeredAt: at('2026-12-02'),
        },
        {
          userId: 'b',
          fillInName: null,
          confirm: false,
          available: null,
          answeredAt: at('2026-12-02'),
        },
      ],
    );
    expect(people.find((p) => p.name === 'Pat')?.available).toBe(true);
    expect(people.find((p) => p.name === 'Bo')?.available).toBeNull();
  });

  it('drops people who left the band', () => {
    const people = mergePeople(
      members,
      [
        {
          userId: 'gone',
          fillInName: null,
          available: true,
          statusAt: at('2026-12-01'),
        },
      ],
      [],
    );
    expect(people.map((p) => p.userId)).toEqual(['a', 'b']);
  });
});

describe('EventPeopleService', () => {
  let prisma: Record<string, Record<string, ReturnType<typeof vi.fn>>>;
  let polls: {
    addFillIn: ReturnType<typeof vi.fn>;
    removeFillIn: ReturnType<typeof vi.fn>;
  };
  let service: EventPeopleService;
  const admin = { userId: 'a', role: 'ADMIN' as const };
  const member = { userId: 'b', role: 'USER' as const };

  beforeEach(() => {
    prisma = {
      event: { findFirst: vi.fn().mockResolvedValue({ id: 'e1' }) },
      membership: {
        findMany: vi.fn().mockResolvedValue(
          members.map((m) => ({
            userId: m.userId,
            user: { displayName: m.displayName },
          })),
        ),
        findFirst: vi.fn().mockResolvedValue({ id: 'm' }),
      },
      eventPerson: {
        findMany: vi.fn().mockResolvedValue([]),
        upsert: vi.fn(),
        create: vi.fn(),
        updateMany: vi.fn(),
        deleteMany: vi.fn(),
      },
      availabilityPoll: { findMany: vi.fn().mockResolvedValue([]) },
    };
    polls = { addFillIn: vi.fn(), removeFillIn: vi.fn() };
    service = new EventPeopleService(
      prisma as unknown as PrismaService,
      polls as unknown as PollsService,
    );
  });

  it('only finds events in the band', async () => {
    prisma.event.findFirst.mockResolvedValue(null);
    await expect(service.list('other-band', 'e1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.event.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'e1', boardId: 'other-band' } }),
    );
  });

  it('lets a member say it for themselves, not for others', async () => {
    await service.setStatus('b1', 'e1', member, {
      userId: 'b',
      available: true,
    });
    expect(prisma.eventPerson.upsert).toHaveBeenCalled();
    await expect(
      service.setStatus('b1', 'e1', member, { userId: 'a', available: true }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.setStatus('b1', 'e1', member, {
        fillInName: 'Pat',
        available: true,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.addFillIn('b1', 'e1', member, 'Pat'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('won’t set someone outside the band', async () => {
    prisma.membership.findFirst.mockResolvedValue(null);
    await expect(
      service.setStatus('b1', 'e1', admin, {
        userId: 'stranger',
        available: true,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('adds a fill-in to the open poll started from the event, so they get a link', async () => {
    prisma.availabilityPoll.findMany.mockResolvedValue([
      {
        id: 'p1',
        kind: 'CONFIRM',
        closedAt: null,
        createdAt: new Date(),
        forEventId: 'e1',
        invitees: [],
      },
    ]);
    await service.addFillIn('b1', 'e1', admin, 'Pat');
    expect(polls.addFillIn).toHaveBeenCalledWith('b1', 'p1', 'Pat');
    expect(prisma.eventPerson.create).toHaveBeenCalledWith({
      data: { eventId: 'e1', fillInName: 'Pat', statusAt: new Date(0) },
    });
  });

  it('refuses a name already on the event', async () => {
    prisma.eventPerson.findMany.mockResolvedValue([
      {
        userId: null,
        fillInName: 'Pat',
        available: null,
        statusAt: new Date(0),
      },
    ]);
    await expect(
      service.addFillIn('b1', 'e1', admin, 'pat'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('removes a fill-in from the event and from each of its polls', async () => {
    prisma.eventPerson.findMany.mockResolvedValue([
      { id: 'r1', fillInName: 'Pat' },
    ]);
    prisma.availabilityPoll.findMany.mockResolvedValue([
      {
        id: 'p1',
        kind: 'CONFIRM',
        closedAt: null,
        createdAt: new Date(),
        forEventId: 'e1',
        invitees: [
          {
            id: 'i9',
            userId: null,
            fillInName: 'Pat',
            available: null,
            answeredAt: null,
          },
        ],
      },
    ]);
    await service.removeFillIn('b1', 'e1', admin, 'Pat');
    expect(prisma.eventPerson.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ['r1'] } },
    });
    expect(polls.removeFillIn).toHaveBeenCalledWith('b1', 'p1', 'i9');
  });

  it('reports the open Confirm poll from the event, not one it was made from', async () => {
    prisma.availabilityPoll.findMany.mockResolvedValue([
      {
        id: 'made',
        kind: 'CONFIRM',
        closedAt: new Date(),
        createdAt: new Date(),
        forEventId: null,
        invitees: [],
      },
      {
        id: 'asking',
        kind: 'CONFIRM',
        closedAt: null,
        createdAt: new Date(),
        forEventId: 'e1',
        invitees: [],
      },
    ]);
    expect((await service.list('b1', 'e1')).openPollId).toBe('asking');
  });
});
