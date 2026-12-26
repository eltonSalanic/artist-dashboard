import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import {
  NUDGE_WAIT_MINUTES,
  POLL_MAX_FILL_INS,
  everyoneAnswered,
  mergeSlots,
  pollQuestion,
  pollTitle,
  type AnswerPollDto,
  type CreatePollDto,
  type DayAnswer,
  type FillInLinkDto,
  type PollDto,
  type PollQueryDto,
} from '@artist/shared';
import { Prisma } from '../../generated/prisma/client.js';
import { fillInPath } from './fill-in-path.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  NotificationsService,
  type NotificationWriter,
} from '../notifications/notifications.service.js';

/** A nudge pings phones, so one an hour is plenty. */
export const NUDGE_COOLDOWN_MS = NUDGE_WAIT_MINUTES * 60_000;

const pollInclude = {
  createdBy: { select: { id: true, displayName: true } },
  invitees: {
    include: {
      user: { select: { id: true, displayName: true, avatarUrl: true } },
    },
    orderBy: { user: { displayName: 'asc' } },
  },
} satisfies Prisma.AvailabilityPollInclude;

type InviteeRow = PollRow['invitees'][number];

type PollRow = Prisma.AvailabilityPollGetPayload<{
  include: typeof pollInclude;
}>;

/** What a fill-in's link opens: the poll, their place on it, and the band. */
export interface FillInPlace {
  name: string;
  poll: PollDto;
  answeredAt: string | null;
  available: boolean | null;
  days: DayAnswer[] | null;
  board: { name: string; theme: unknown };
}

/**
 * Availability polls: an admin asks some of the band whether they're free on a
 * day (CONFIRM), or which days and times work (FIND). The whole band can read
 * a poll; only the people asked answer it. That can include fill-ins: people
 * outside the band, who answer from a private link (FillInsController). Only
 * admins start, nudge, close or turn one into an event (`poll.manage`, enforced by the controller's
 * ADMIN routes).
 */
@Injectable()
export class PollsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(boardId: string, query: PollQueryDto): Promise<PollDto[]> {
    const rows = await this.prisma.availabilityPoll.findMany({
      where: { boardId, ...(query.open ? { closedAt: null } : {}) },
      include: pollInclude,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return rows.map(toDto);
  }

  async findOne(boardId: string, pollId: string): Promise<PollDto> {
    return toDto(await this.load(this.prisma, boardId, pollId));
  }

  async create(
    boardId: string,
    dto: CreatePollDto,
    actorId: string,
  ): Promise<PollDto> {
    const members = await this.prisma.membership.findMany({
      where: { boardId },
      select: { userId: true, user: { select: { displayName: true } } },
    });
    const memberIds = new Set(members.map((m) => m.userId));
    const stranger = dto.inviteeIds.find((id) => !memberIds.has(id));
    if (stranger) {
      throw new BadRequestException('Everyone asked must be in the band');
    }
    // The admin asking counts too: they answer like everyone else.
    const inviteeIds = [...new Set([actorId, ...dto.inviteeIds])];
    const actorName =
      members.find((m) => m.userId === actorId)?.user.displayName ?? 'An admin';

    const days = dto.kind === 'CONFIRM' ? [dto.day] : [...dto.days].sort();
    const startMinute =
      dto.kind === 'CONFIRM' ? (dto.startMinute ?? null) : null;
    const endMinute = dto.kind === 'CONFIRM' ? (dto.endMinute ?? null) : null;
    const title = dto.title?.trim() || null;
    if (dto.forEventId) {
      const event = await this.prisma.event.findFirst({
        where: { id: dto.forEventId, boardId },
        select: { id: true },
      });
      if (!event)
        throw new BadRequestException('That event isn’t in this band');
    }

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.availabilityPoll.create({
        data: {
          boardId,
          kind: dto.kind,
          eventType: dto.eventType,
          title,
          description: dto.description?.trim() || null,
          location: dto.location?.trim() || null,
          address: dto.address?.trim() || null,
          days,
          startMinute,
          endMinute,
          findTime: dto.kind === 'FIND' ? dto.findTime : false,
          forEventId: dto.forEventId ?? null,
          createdById: actorId,
          invitees: {
            create: [
              ...inviteeIds.map((userId) =>
                // The asker of a Confirm poll is free on the day they picked;
                // they can still change it.
                userId === actorId && dto.kind === 'CONFIRM'
                  ? { userId, available: true, answeredAt: new Date() }
                  : { userId },
              ),
              ...(dto.fillIns ?? []).map(newFillIn),
            ],
          },
        },
        include: pollInclude,
      });

      const words = {
        pollTitle: pollTitle({ title, eventType: dto.eventType }),
        question: pollQuestion({
          kind: dto.kind,
          days,
          startMinute,
          endMinute,
        }),
      };
      const others = inviteeIds.filter((id) => id !== actorId);
      await tx.mentionNotification.createMany({
        data: others.map((userId) => ({
          boardId,
          userId,
          kind: 'POLL' as const,
          pollId: created.id,
          actorName,
          taskTitle: words.pollTitle,
          excerpt: words.question,
        })),
      });
      await this.notifications.queue(
        tx,
        others.map((userId) => ({
          boardId,
          userId,
          category: 'SCHEDULE' as const,
          template: 'poll-created',
          dedupeKey: `poll-created:${created.id}:${userId}`,
          payload: { pollId: created.id, actorName, ...words },
        })),
      );
      return toDto(created);
    });
  }

  /** The caller's own answer. Changing it is fine until the poll closes. */
  async answer(
    boardId: string,
    pollId: string,
    dto: AnswerPollDto,
    userId: string,
  ): Promise<PollDto> {
    return this.prisma.$transaction(async (tx) => {
      const poll = await this.load(tx, boardId, pollId);
      const invitee = poll.invitees.find((i) => i.userId === userId);
      if (!invitee) {
        // A closed poll says so first, to anyone.
        if (poll.closedAt) throw new BadRequestException('This poll is closed');
        throw new ForbiddenException('You weren’t asked on this poll');
      }
      return this.saveAnswer(tx, poll, invitee, dto);
    });
  }

  /** What a fill-in's link opens. A closed poll still opens, to say so. */
  async fillInPlace(token: string): Promise<FillInPlace> {
    const invitee = await this.findFillIn(this.prisma, token);
    const { board, ...poll } = invitee.poll;
    return {
      name: invitee.fillInName ?? '',
      poll: toDto(poll),
      answeredAt: invitee.answeredAt?.toISOString() ?? null,
      available: invitee.available,
      days: (invitee.days as DayAnswer[] | null) ?? null,
      board,
    };
  }

  /** A fill-in's answer, by the token in their link. */
  async answerAsFillIn(token: string, dto: AnswerPollDto): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { poll, ...place } = await this.findFillIn(tx, token);
      const invitee = poll.invitees.find((i) => i.id === place.id);
      if (!invitee) throw new NotFoundException('Link not found');
      await this.saveAnswer(tx, poll, invitee, dto);
    });
  }

  /** Asks someone outside the band, by name. The admin then sends them the link. */
  async addFillIn(
    boardId: string,
    pollId: string,
    name: string,
  ): Promise<FillInLinkDto> {
    return this.prisma.$transaction(async (tx) => {
      const poll = await this.load(tx, boardId, pollId);
      if (poll.closedAt) throw new BadRequestException('This poll is closed');
      const count = poll.invitees.filter((i) => i.userId === null).length;
      if (count >= POLL_MAX_FILL_INS) {
        throw new BadRequestException(
          `A poll can ask up to ${POLL_MAX_FILL_INS} fill-ins`,
        );
      }
      const created = await tx.pollInvitee.create({
        data: { pollId, ...newFillIn(name) },
      });
      // The poll is waiting on someone again, so "everyone has answered" is
      // news once more when they do.
      await tx.availabilityPoll.update({
        where: { id: pollId },
        data: { completedAt: null },
      });
      return toLink(created);
    });
  }

  /** A fill-in's link, for an admin to send (again). */
  async fillInLink(
    boardId: string,
    pollId: string,
    inviteeId: string,
  ): Promise<FillInLinkDto> {
    const poll = await this.load(this.prisma, boardId, pollId);
    return toLink(requireFillIn(poll, inviteeId));
  }

  /** Takes a fill-in off the poll: their answer goes and their link stops working. */
  async removeFillIn(
    boardId: string,
    pollId: string,
    inviteeId: string,
  ): Promise<PollDto> {
    return this.prisma.$transaction(async (tx) => {
      const poll = await this.load(tx, boardId, pollId);
      requireFillIn(poll, inviteeId);
      await tx.pollInvitee.delete({ where: { id: inviteeId } });
      const updated = await this.load(tx, boardId, pollId);
      const dto = toDto(updated);
      if (!updated.completedAt && everyoneAnswered(dto.invitees)) {
        // Everyone left has answered. The admin removing them can see that,
        // so it's marked without a push.
        await tx.availabilityPoll.update({
          where: { id: pollId },
          data: { completedAt: new Date() },
        });
      }
      return dto;
    });
  }

  /** Pings everyone asked who hasn't answered yet. */
  async nudge(boardId: string, pollId: string, actorId: string) {
    const poll = await this.load(this.prisma, boardId, pollId);
    if (poll.closedAt) throw new BadRequestException('This poll is closed');
    const now = Date.now();
    if (poll.nudgedAt && now - poll.nudgedAt.getTime() < NUDGE_COOLDOWN_MS) {
      throw new HttpException(
        'Everyone was nudged less than an hour ago',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const waiting = poll.invitees
      .filter((i) => i.answeredAt === null && i.userId !== actorId)
      .map((i) => i.userId)
      // Fill-ins have no app to ping; an admin sends them their link again.
      .filter((userId) => userId !== null);
    if (waiting.length === 0) {
      throw new BadRequestException('No bandmates left to nudge');
    }
    const stamp = new Date(now);
    await this.prisma.$transaction(async (tx) => {
      await tx.availabilityPoll.update({
        where: { id: pollId },
        data: { nudgedAt: stamp },
      });
      await this.notifications.queue(
        tx,
        waiting.map((userId) => ({
          boardId,
          userId,
          category: 'SCHEDULE' as const,
          template: 'poll-nudge',
          dedupeKey: `poll-nudge:${pollId}:${userId}:${stamp.toISOString()}`,
          payload: { pollId, ...words(poll) },
        })),
      );
    });
    return { nudged: waiting.length };
  }

  async close(boardId: string, pollId: string): Promise<PollDto> {
    await this.load(this.prisma, boardId, pollId);
    await this.prisma.availabilityPoll.update({
      where: { id: pollId },
      data: { closedAt: new Date() },
    });
    return this.findOne(boardId, pollId);
  }

  async reopen(boardId: string, pollId: string): Promise<PollDto> {
    await this.load(this.prisma, boardId, pollId);
    await this.prisma.availabilityPoll.update({
      where: { id: pollId },
      data: { closedAt: null },
    });
    return this.findOne(boardId, pollId);
  }

  /** The event made from this poll. Linking it closes the poll. */
  async linkEvent(
    boardId: string,
    pollId: string,
    eventId: string,
  ): Promise<PollDto> {
    await this.load(this.prisma, boardId, pollId);
    const event = await this.prisma.event.findFirst({
      where: { id: eventId, boardId },
      select: { id: true },
    });
    if (!event) throw new NotFoundException('Event not found');
    await this.prisma.availabilityPoll.update({
      where: { id: pollId },
      data: { eventId, closedAt: new Date() },
    });
    return this.findOne(boardId, pollId);
  }

  async remove(boardId: string, pollId: string) {
    await this.load(this.prisma, boardId, pollId);
    // Inbox rows and answers cascade with it.
    await this.prisma.availabilityPoll.delete({ where: { id: pollId } });
    return { deleted: true };
  }

  /** Checks and saves one person's answer, and tells the admins if it was the last. */
  private async saveAnswer(
    tx: NotificationWriter,
    poll: PollRow,
    invitee: InviteeRow,
    dto: AnswerPollDto,
  ): Promise<PollDto> {
    if (poll.closedAt) throw new BadRequestException('This poll is closed');
    const data =
      poll.kind === 'CONFIRM'
        ? { available: requireAvailable(dto) }
        : { days: cleanDays(poll, dto) as unknown as Prisma.InputJsonValue };
    await tx.pollInvitee.update({
      where: { id: invitee.id },
      data: { ...data, answeredAt: new Date() },
    });

    const updated = await this.load(tx, poll.boardId, poll.id);
    const dtoOut = toDto(updated);
    if (!updated.completedAt && everyoneAnswered(dtoOut.invitees)) {
      // Once per poll, however many times answers change afterwards (adding a
      // fill-in starts it over).
      const claimed = await tx.availabilityPoll.updateMany({
        where: { id: poll.id, completedAt: null },
        data: { completedAt: new Date() },
      });
      if (claimed.count === 1) {
        await this.queueComplete(tx, updated, invitee);
      }
    }
    return dtoOut;
  }

  private async findFillIn(client: NotificationWriter, token: string) {
    const invitee = await client.pollInvitee.findUnique({
      where: { fillInToken: token },
      include: {
        poll: {
          include: {
            ...pollInclude,
            board: { select: { name: true, theme: true } },
          },
        },
      },
    });
    if (!invitee) throw new NotFoundException('Link not found');
    return invitee;
  }

  private async queueComplete(
    tx: NotificationWriter,
    poll: PollRow,
    last: InviteeRow,
  ) {
    const admins = await tx.membership.findMany({
      where: { boardId: poll.boardId, role: 'ADMIN' },
      select: { userId: true },
    });
    await this.notifications.queue(
      tx,
      admins
        // Whoever answered last already knows.
        .filter((a) => a.userId !== last.userId)
        .map((a) => ({
          boardId: poll.boardId,
          userId: a.userId,
          category: 'SCHEDULE' as const,
          template: 'poll-complete',
          // By who completed it: a fill-in added later completes it again.
          dedupeKey: `poll-complete:${poll.id}:${last.id}:${a.userId}`,
          payload: { pollId: poll.id, ...words(poll) },
        })),
    );
  }

  private async load(
    client: NotificationWriter,
    boardId: string,
    pollId: string,
  ): Promise<PollRow> {
    const poll = await client.availabilityPoll.findFirst({
      where: { id: pollId, boardId },
      include: pollInclude,
    });
    if (!poll) throw new NotFoundException('Poll not found');
    return poll;
  }
}

function newFillIn(name: string) {
  return {
    fillInName: name,
    // 144 random bits: not guessable, and short enough for a text.
    fillInToken: randomBytes(18).toString('base64url'),
  };
}

function requireFillIn(poll: PollRow, inviteeId: string): InviteeRow {
  const invitee = poll.invitees.find(
    (i) => i.id === inviteeId && i.userId === null,
  );
  if (!invitee) throw new NotFoundException('Fill-in not found');
  return invitee;
}

function toLink(row: {
  id: string;
  fillInName: string | null;
  fillInToken: string | null;
}): FillInLinkDto {
  return {
    inviteeId: row.id,
    name: row.fillInName ?? '',
    path: fillInPath(row.fillInToken ?? ''),
  };
}

function words(poll: PollRow) {
  return {
    pollTitle: pollTitle(poll),
    question: pollQuestion(poll),
  };
}

function requireAvailable(dto: AnswerPollDto): boolean {
  if (typeof dto.available !== 'boolean') {
    throw new BadRequestException('Answer yes or no');
  }
  return dto.available;
}

/**
 * A Find answer, checked against the poll: only days it asks about, each once;
 * time slots merged when it asks for times, dropped when it doesn't.
 */
export function cleanDays(
  poll: { days: string[]; findTime: boolean },
  dto: AnswerPollDto,
): DayAnswer[] {
  if (!Array.isArray(dto.days)) {
    throw new BadRequestException('Mark the days you are free');
  }
  const asked = new Set(poll.days);
  const seen = new Set<string>();
  const out: DayAnswer[] = [];
  for (const entry of dto.days) {
    if (!asked.has(entry.day)) {
      throw new BadRequestException(
        `${entry.day} isn’t one of the poll’s days`,
      );
    }
    if (seen.has(entry.day)) {
      throw new BadRequestException(`${entry.day} is listed twice`);
    }
    seen.add(entry.day);
    if (poll.findTime && entry.slots.length === 0) {
      throw new BadRequestException(
        `Add the times you are free on ${entry.day}`,
      );
    }
    out.push({
      day: entry.day,
      slots: poll.findTime ? mergeSlots(entry.slots) : [],
    });
  }
  return out.sort((a, b) => a.day.localeCompare(b.day));
}

function toDto(row: PollRow): PollDto {
  return {
    id: row.id,
    boardId: row.boardId,
    kind: row.kind,
    eventType: row.eventType,
    title: row.title,
    description: row.description,
    location: row.location,
    address: row.address,
    days: row.days,
    startMinute: row.startMinute,
    endMinute: row.endMinute,
    findTime: row.findTime,
    closedAt: row.closedAt?.toISOString() ?? null,
    eventId: row.eventId,
    forEventId: row.forEventId,
    nudgedAt: row.nudgedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    createdBy: row.createdBy,
    invitees: row.invitees.map((i) => ({
      userId: i.userId ?? i.id,
      fillIn: i.userId === null,
      displayName: i.user?.displayName ?? i.fillInName ?? '',
      avatarUrl: i.user?.avatarUrl ?? null,
      answeredAt: i.answeredAt?.toISOString() ?? null,
      available: i.available,
      days: (i.days as DayAnswer[] | null) ?? null,
    })),
  };
}
