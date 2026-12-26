import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  can,
  type BoardRole,
  type EventPeopleDto,
  type SetEventPersonDto,
} from '@artist/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { fillInKey, mergePeople } from './event-people.js';
import { PollsService } from './polls.service.js';

export interface PeopleActor {
  userId: string;
  role: BoardRole;
}

/**
 * Who can go to an event. Everyone says it for themselves; admins
 * (`event.people`) say it for anyone and add or remove fill-ins. The event's
 * polls feed in too: those started from its page (`forEventId`) and the one it
 * was made from. Nothing here sends a notification.
 */
@Injectable()
export class EventPeopleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly polls: PollsService,
  ) {}

  async list(boardId: string, eventId: string): Promise<EventPeopleDto> {
    await this.requireEvent(boardId, eventId);
    const [members, rows, polls] = await Promise.all([
      this.prisma.membership.findMany({
        where: { boardId },
        select: { userId: true, user: { select: { displayName: true } } },
        orderBy: { user: { displayName: 'asc' } },
      }),
      this.prisma.eventPerson.findMany({ where: { eventId } }),
      this.linkedPolls(boardId, eventId),
    ]);
    const people = mergePeople(
      members.map((m) => ({
        userId: m.userId,
        displayName: m.user.displayName,
      })),
      rows,
      polls.flatMap((p) =>
        p.invitees.map((i) => ({ ...i, confirm: p.kind === 'CONFIRM' })),
      ),
    );
    const open = polls
      .filter(
        (p) => p.forEventId === eventId && !p.closedAt && p.kind === 'CONFIRM',
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
    return { people, openPollId: open?.id ?? null };
  }

  async setStatus(
    boardId: string,
    eventId: string,
    actor: PeopleActor,
    dto: SetEventPersonDto,
  ): Promise<EventPeopleDto> {
    await this.requireEvent(boardId, eventId);
    const now = new Date();
    if (dto.userId) {
      if (dto.userId !== actor.userId) this.requireAdmin(actor);
      const member = await this.prisma.membership.findFirst({
        where: { boardId, userId: dto.userId },
        select: { id: true },
      });
      if (!member) throw new BadRequestException('They aren’t in the band');
      await this.prisma.eventPerson.upsert({
        where: { eventId_userId: { eventId, userId: dto.userId } },
        create: {
          eventId,
          userId: dto.userId,
          available: dto.available,
          statusAt: now,
        },
        update: { available: dto.available, statusAt: now },
      });
    } else {
      this.requireAdmin(actor);
      const name = dto.fillInName!;
      const current = await this.list(boardId, eventId);
      const person = current.people.find(
        (p) => p.fillIn && fillInKey(p.name) === fillInKey(name),
      );
      if (!person) throw new NotFoundException('Fill-in not found');
      const rows = await this.fillInRows(eventId, name);
      if (rows.length > 0) {
        await this.prisma.eventPerson.updateMany({
          where: { id: { in: rows.map((r) => r.id) } },
          data: { available: dto.available, statusAt: now },
        });
      } else {
        await this.prisma.eventPerson.create({
          data: {
            eventId,
            fillInName: person.name,
            available: dto.available,
            statusAt: now,
          },
        });
      }
    }
    return this.list(boardId, eventId);
  }

  /** A name only, until a poll asks them. An open poll from the event asks them now. */
  async addFillIn(
    boardId: string,
    eventId: string,
    actor: PeopleActor,
    name: string,
  ): Promise<EventPeopleDto> {
    this.requireAdmin(actor);
    const current = await this.list(boardId, eventId);
    const same = current.people.find(
      (p) => p.fillIn && fillInKey(p.name) === fillInKey(name),
    );
    if (same) {
      throw new BadRequestException(`${same.name} is already on this event`);
    }
    if (current.openPollId) {
      await this.polls.addFillIn(boardId, current.openPollId, name.trim());
    }
    // Saying nothing yet; dated long ago so any answer counts over it.
    await this.prisma.eventPerson.create({
      data: { eventId, fillInName: name.trim(), statusAt: new Date(0) },
    });
    return this.list(boardId, eventId);
  }

  /** Off the event and off its polls: their links stop working. */
  async removeFillIn(
    boardId: string,
    eventId: string,
    actor: PeopleActor,
    name: string,
  ): Promise<EventPeopleDto> {
    this.requireAdmin(actor);
    await this.requireEvent(boardId, eventId);
    const rows = await this.fillInRows(eventId, name);
    const polls = await this.linkedPolls(boardId, eventId);
    const places = polls.flatMap((p) =>
      p.invitees
        .filter(
          (i) => i.fillInName && fillInKey(i.fillInName) === fillInKey(name),
        )
        .map((i) => ({ pollId: p.id, inviteeId: i.id })),
    );
    if (rows.length === 0 && places.length === 0) {
      throw new NotFoundException('Fill-in not found');
    }
    await this.prisma.eventPerson.deleteMany({
      where: { id: { in: rows.map((r) => r.id) } },
    });
    for (const place of places) {
      await this.polls.removeFillIn(boardId, place.pollId, place.inviteeId);
    }
    return this.list(boardId, eventId);
  }

  private requireAdmin(actor: PeopleActor) {
    if (!can(actor.role, 'event.people')) {
      throw new ForbiddenException('Only board admins can do that');
    }
  }

  private async requireEvent(boardId: string, eventId: string) {
    const event = await this.prisma.event.findFirst({
      where: { id: eventId, boardId },
      select: { id: true },
    });
    if (!event) throw new NotFoundException('Event not found');
  }

  private async fillInRows(eventId: string, name: string) {
    const rows = await this.prisma.eventPerson.findMany({
      where: { eventId, userId: null },
      select: { id: true, fillInName: true },
    });
    return rows.filter(
      (r) => r.fillInName && fillInKey(r.fillInName) === fillInKey(name),
    );
  }

  /** Polls started from the event's page, and the one it was made from. */
  private linkedPolls(boardId: string, eventId: string) {
    return this.prisma.availabilityPoll.findMany({
      where: { boardId, OR: [{ forEventId: eventId }, { eventId }] },
      select: {
        id: true,
        kind: true,
        closedAt: true,
        createdAt: true,
        forEventId: true,
        invitees: {
          select: {
            id: true,
            userId: true,
            fillInName: true,
            available: true,
            answeredAt: true,
          },
        },
      },
    });
  }
}
