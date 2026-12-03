import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  BoardRole,
  CreateChecklistItemDto,
  CreateTaskDto,
  ReorderTaskDto,
  SetAssigneesDto,
  SetTaskReminderDto,
  TaskQueryDto,
  SetTaskReminderResult,
  TaskReminderDto,
  UpdateChecklistItemDto,
  UpdateTaskDto,
} from '@artist/shared';
import { can } from '@artist/shared';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ActivityService } from '../activity/activity.service.js';
import {
  attachmentObjectPaths,
  StorageService,
} from '../storage/storage.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { countOpen } from './open-subtasks.js';

const SORT_GAP = 1024;

const taskInclude = {
  status: true,
  assignees: { include: { user: true } },
  // Subtask ids and their archived state, rather than a `_count`: which
  // subtasks are visible depends on whether the *parent* is archived, and
  // `_count` can't express a filter that reads the parent row. Their status,
  // and their own live subtasks', make `openSubtaskCount`: what completing
  // this task would also finish.
  subtasks: {
    select: {
      id: true,
      archivedAt: true,
      status: { select: { isDone: true } },
      subtasks: {
        where: { archivedAt: null },
        select: { status: { select: { isDone: true } } },
      },
    },
  },
  _count: { select: { checklist: true } },
  checklist: { orderBy: { sortOrder: 'asc' as const } },
  goal: { select: { id: true, title: true } },
  event: { select: { id: true, title: true, type: true, startsAt: true } },
} satisfies Prisma.TaskInclude;

/**
 * A task's subtasks are shown in the same state as the task itself: a live
 * task lists its live subtasks, and an archived one lists its whole subtree.
 * Archiving cascades, so those are the subtasks that went down with it — and
 * since the archive lists only roots, the parent is the one place they can
 * still be reached.
 */
function visibleSubtasks<T extends { archivedAt: Date | null }>(
  parent: { archivedAt: Date | null },
  subtasks: T[],
): T[] {
  if (parent.archivedAt !== null) return subtasks;
  return subtasks.filter((subtask) => subtask.archivedAt === null);
}

/** Fields a regular member may change on someone else's task. */
const USER_EDITABLE_FIELDS: ReadonlySet<keyof UpdateTaskDto> = new Set([
  'statusId',
]);

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
    private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(boardId: string, query: TaskQueryDto) {
    const orderBy: Prisma.TaskOrderByWithRelationInput[] =
      query.sort === 'order'
        ? [{ sortOrder: 'asc' }]
        : query.sort === 'dueDate'
          ? [{ dueDate: { sort: 'asc', nulls: 'last' } }, { sortOrder: 'asc' }]
          : query.sort === 'priority'
            ? [{ priority: 'asc' }, { sortOrder: 'asc' }] // enum order: HIGH, MEDIUM, LOW
            : [{ createdAt: 'desc' }];

    const tasks = await this.prisma.task.findMany({
      where: {
        boardId,
        ...(query.includeArchived ? {} : { archivedAt: null }),
        ...(query.search
          ? { title: { contains: query.search, mode: 'insensitive' } }
          : {}),
        ...(query.statusId ? { statusId: query.statusId } : {}),
        ...(query.priority ? { priority: query.priority } : {}),
        ...(query.assigneeId
          ? { assignees: { some: { userId: query.assigneeId } } }
          : {}),
        ...(query.goalId ? { goalId: query.goalId } : {}),
        ...(query.eventId ? { eventId: query.eventId } : {}),
      },
      include: taskInclude,
      orderBy,
    });
    return tasks.map(this.toDto);
  }

  async findOne(boardId: string, taskId: string) {
    const task = await this.prisma.task.findFirst({
      where: { id: taskId, boardId },
      include: {
        ...taskInclude,
        subtasks: { include: taskInclude, orderBy: { sortOrder: 'asc' } },
        createdBy: true,
      },
    });
    if (!task) throw new NotFoundException('Task not found');
    return {
      ...this.toDto(task),
      createdBy: {
        id: task.createdBy.id,
        displayName: task.createdBy.displayName,
      },
      subtasks: visibleSubtasks(task, task.subtasks).map(this.toDto),
    };
  }

  async create(
    boardId: string,
    userId: string,
    role: BoardRole,
    dto: CreateTaskDto,
  ) {
    const action = dto.parentTaskId ? 'task.createSubtask' : 'task.create';
    if (!can(role, action)) {
      throw new ForbiddenException('Only board admins can create tasks');
    }

    if (dto.parentTaskId) {
      const parent = await this.prisma.task.findFirst({
        where: { id: dto.parentTaskId, boardId, archivedAt: null },
        include: { parentTask: { select: { parentTaskId: true } } },
      });
      if (!parent) throw new NotFoundException('Task not found');
      // Root tasks are depth 0; subtasks may nest at most 2 levels deep.
      if (parent.parentTask?.parentTaskId) {
        throw new BadRequestException('Subtasks can only go two levels deep');
      }
    }

    const statusId = dto.statusId ?? (await this.defaultStatusId(boardId));
    await this.assertStatusInBoard(boardId, statusId);
    if (dto.goalId) await this.assertGoalInBoard(boardId, dto.goalId);
    if (dto.eventId) await this.assertEventInBoard(boardId, dto.eventId);
    await this.assertAssigneesAreMembers(boardId, dto.assigneeIds);

    const last = await this.prisma.task.aggregate({
      where: { boardId, parentTaskId: dto.parentTaskId ?? null },
      _max: { sortOrder: true },
    });

    const task = await this.prisma.$transaction(async (tx) => {
      const created = await tx.task.create({
        data: {
          boardId,
          title: dto.title,
          priority: dto.priority,
          statusId,
          dueDate: dto.dueDate ?? null,
          parentTaskId: dto.parentTaskId ?? null,
          goalId: dto.goalId ?? null,
          eventId: dto.eventId ?? null,
          createdById: userId,
          sortOrder: (last._max.sortOrder ?? 0) + SORT_GAP,
          assignees: {
            create: dto.assigneeIds.map((assigneeId) => ({
              userId: assigneeId,
            })),
          },
        },
        include: taskInclude,
      });

      await this.activity.log(tx, {
        boardId,
        type: 'TASK_CREATED',
        actorId: userId,
        meta: {
          taskId: created.id,
          taskTitle: created.title,
          isSubtask: created.parentTaskId !== null,
        },
      });
      for (const assignee of created.assignees) {
        await this.activity.log(tx, {
          boardId,
          type: 'MEMBER_ASSIGNED',
          actorId: userId,
          meta: {
            taskId: created.id,
            taskTitle: created.title,
            memberId: assignee.user.id,
            memberName: assignee.user.displayName,
          },
        });
      }

      // Trigger 2, for people handed a task the moment it exists.
      await this.queueAssignmentNotices(tx, {
        boardId,
        actorId: userId,
        taskId: created.id,
        taskTitle: created.title,
        dueDate: created.dueDate,
        assigned: created.assignees.map((a) => ({
          userId: a.user.id,
          createdAt: a.createdAt,
        })),
        unassigned: [],
      });
      return created;
    });
    return this.toDto(task);
  }

  async update(
    boardId: string,
    taskId: string,
    userId: string,
    role: BoardRole,
    dto: UpdateTaskDto,
  ) {
    const existing = await this.prisma.task.findFirst({
      where: { id: taskId, boardId },
      include: { status: true, assignees: { select: { userId: true } } },
    });
    if (!existing) throw new NotFoundException('Task not found');

    const fields = Object.keys(dto) as (keyof UpdateTaskDto)[];
    if (!can(role, 'task.editFields')) {
      const blocked = fields.filter((f) => !USER_EDITABLE_FIELDS.has(f));
      if (blocked.length > 0) {
        throw new ForbiddenException(
          `Members can only change a task's status (attempted: ${blocked.join(', ')})`,
        );
      }
      // Members may only restatus tasks they're assigned to.
      const isAssignee = existing.assignees.some((a) => a.userId === userId);
      if (!isAssignee) {
        throw new ForbiddenException(
          'You can only change the status of tasks assigned to you',
        );
      }
    }
    if (dto.statusId) await this.assertStatusInBoard(boardId, dto.statusId);
    if (dto.goalId) await this.assertGoalInBoard(boardId, dto.goalId);
    if (dto.eventId) await this.assertEventInBoard(boardId, dto.eventId);

    const task = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.task.update({
        where: { id: taskId },
        data: dto,
        include: taskInclude,
      });

      if (dto.statusId && dto.statusId !== existing.statusId) {
        await this.activity.log(tx, {
          boardId,
          type: 'STATUS_CHANGED',
          actorId: userId,
          meta: {
            taskId,
            taskTitle: updated.title,
            fromStatus: existing.status.name,
            toStatus: updated.status.name,
          },
        });
        // Only the crossing into a done column counts as completion — moving
        // between two done columns isn't news.
        if (updated.status.isDone && !existing.status.isDone) {
          await this.activity.log(tx, {
            boardId,
            type: 'TASK_COMPLETED',
            actorId: userId,
            meta: { taskId, taskTitle: updated.title },
          });
          // A task is not done while its subtasks are not: they go with it,
          // into the same done status. Both clients say how many first.
          await this.finish(
            tx,
            boardId,
            await this.openDescendants(tx, [taskId]),
            updated.statusId,
            userId,
          );
        }
      }
      return updated;
    });
    return this.toDto(task);
  }

  /**
   * Finish every open task linked to a goal, and every open subtask under
   * them, which completing the goal does: a goal is not done while its to-dos
   * are not. Each one moves to the board's first done status. Runs in the
   * goal's transaction, so the two land together or not at all. Returns how
   * many were finished.
   *
   * Subtasks are reached through their parent rather than by `goalId`: a
   * subtask is rarely linked to the goal itself, and a done task's open
   * subtasks count too.
   */
  async completeForGoal(
    tx: Prisma.TransactionClient,
    boardId: string,
    goalId: string,
    actorId: string,
  ): Promise<number> {
    const linked = await tx.task.findMany({
      where: { boardId, goalId, archivedAt: null },
      select: { id: true, title: true, status: { select: { isDone: true } } },
    });
    const open = [
      ...linked
        .filter((task) => !task.status.isDone)
        .map(({ id, title }) => ({ id, title })),
      ...(await this.openDescendants(
        tx,
        linked.map((task) => task.id),
      )),
    ];
    if (open.length === 0) return 0;

    const done = await tx.taskStatus.findFirst({
      where: { boardId, isDone: true },
      orderBy: { sortOrder: 'asc' },
    });
    if (!done) {
      throw new BadRequestException(
        "This band has no done status to move the goal's tasks to",
      );
    }

    await this.finish(tx, boardId, open, done.id, actorId);
    return open.length;
  }

  /**
   * The open, live tasks under these, at any depth. A done subtask is still
   * descended into — it can sit over a sub-subtask that is not — and an
   * archived one is not, with everything under it.
   */
  private async openDescendants(
    tx: Prisma.TransactionClient,
    rootIds: string[],
  ): Promise<{ id: string; title: string }[]> {
    const open: { id: string; title: string }[] = [];
    let parents = rootIds;
    while (parents.length > 0) {
      const children = await tx.task.findMany({
        where: { parentTaskId: { in: parents }, archivedAt: null },
        select: { id: true, title: true, status: { select: { isDone: true } } },
      });
      for (const child of children) {
        if (!child.status.isDone)
          open.push({ id: child.id, title: child.title });
      }
      parents = children.map((child) => child.id);
    }
    return open;
  }

  /**
   * Move tasks finished by something else — a parent, a goal — to a done
   * status. Logged as one completion per task, without the STATUS_CHANGED
   * line a single change also writes: ten tasks finished by one tick would
   * otherwise be twenty lines of feed for one thing someone did.
   */
  private async finish(
    tx: Prisma.TransactionClient,
    boardId: string,
    tasks: { id: string; title: string }[],
    statusId: string,
    actorId: string,
  ) {
    if (tasks.length === 0) return;
    await tx.task.updateMany({
      where: { id: { in: tasks.map((task) => task.id) } },
      data: { statusId },
    });
    for (const task of tasks) {
      await this.activity.log(tx, {
        boardId,
        type: 'TASK_COMPLETED',
        actorId,
        meta: { taskId: task.id, taskTitle: task.title },
      });
    }
  }

  /**
   * The caller's own upcoming "Remind me at" times on this board. Past ones
   * are left out: once a reminder has fired it is spent, and the app shows
   * the field as empty again.
   */
  async myReminders(
    boardId: string,
    userId: string,
    now = new Date(),
  ): Promise<TaskReminderDto[]> {
    const rows = await this.prisma.taskReminder.findMany({
      where: { userId, remindAt: { gt: now }, task: { boardId } },
      select: { taskId: true, remindAt: true },
      orderBy: { remindAt: 'asc' },
    });
    return rows.map((row) => ({
      taskId: row.taskId,
      remindAt: row.remindAt.toISOString(),
    }));
  }

  /**
   * Sets or clears the caller's own reminder on a task. Any member may set one
   * on any task, including one they can't edit: it changes nothing anyone
   * else sees.
   */
  async setMyReminder(
    boardId: string,
    taskId: string,
    userId: string,
    dto: SetTaskReminderDto,
  ): Promise<SetTaskReminderResult> {
    const task = await this.prisma.task.findFirst({
      where: { id: taskId, boardId },
      select: { id: true },
    });
    if (!task) throw new NotFoundException('Task not found');

    if (dto.remindAt === null) {
      await this.prisma.taskReminder.deleteMany({ where: { taskId, userId } });
      // An object rather than `null`: Nest sends a null as an empty body,
      // which the client can't parse as JSON.
      return { taskId, remindAt: null };
    }

    const remindAt = new Date(dto.remindAt);
    const row = await this.prisma.taskReminder.upsert({
      where: { taskId_userId: { taskId, userId } },
      create: { taskId, userId, remindAt },
      update: { remindAt },
      select: { taskId: true, remindAt: true },
    });
    return { taskId: row.taskId, remindAt: row.remindAt.toISOString() };
  }

  async remove(boardId: string, taskId: string) {
    await this.getOwned(boardId, taskId);
    await this.removeMany(boardId, [taskId]);
    return { deleted: true };
  }

  /**
   * Permanently delete whole task subtrees. Subtasks, comments and attachment
   * rows all cascade in the database, but the stored objects don't — their
   * paths are collected before the rows are gone.
   *
   * Ids may overlap (a root and its own subtask): deleting the root cascades
   * the child, and `deleteMany` simply doesn't match what's already gone.
   */
  async removeMany(boardId: string, rootTaskIds: string[]) {
    if (rootTaskIds.length === 0) return;

    const trees = await Promise.all(
      rootTaskIds.map((id) => this.collectTaskTree(id)),
    );
    const taskIds = [...new Set(trees.flat())];
    const attachments = await this.prisma.attachment.findMany({
      where: {
        OR: [
          { taskId: { in: taskIds } },
          { comment: { taskId: { in: taskIds } } },
        ],
      },
      select: { storagePath: true, thumbnailPath: true },
    });

    await this.prisma.task.deleteMany({
      where: { id: { in: rootTaskIds }, boardId },
    });
    await this.storage.remove(attachmentObjectPaths(attachments));
  }

  /** The task plus its descendants — nesting is capped at two levels. */
  async collectTaskTree(taskId: string): Promise<string[]> {
    const children = await this.prisma.task.findMany({
      where: { parentTaskId: taskId },
      select: { id: true },
    });
    if (children.length === 0) return [taskId];
    const grandchildren = await this.prisma.task.findMany({
      where: { parentTaskId: { in: children.map((c) => c.id) } },
      select: { id: true },
    });
    return [
      taskId,
      ...children.map((c) => c.id),
      ...grandchildren.map((g) => g.id),
    ];
  }

  /** Fractional reordering among siblings (same parent, same board). */
  async reorder(boardId: string, taskId: string, dto: ReorderTaskDto) {
    const task = await this.getOwned(boardId, taskId);

    let newOrder: number;
    if (dto.afterTaskId === null) {
      const first = await this.prisma.task.findFirst({
        where: {
          boardId,
          parentTaskId: task.parentTaskId,
          archivedAt: null,
          id: { not: taskId },
        },
        orderBy: { sortOrder: 'asc' },
        select: { sortOrder: true },
      });
      newOrder = first ? first.sortOrder - SORT_GAP : SORT_GAP;
    } else {
      const after = await this.getOwned(boardId, dto.afterTaskId);
      if (after.parentTaskId !== task.parentTaskId) {
        throw new BadRequestException(
          'Tasks can only be reordered among their siblings',
        );
      }
      const next = await this.prisma.task.findFirst({
        where: {
          boardId,
          parentTaskId: task.parentTaskId,
          archivedAt: null,
          sortOrder: { gt: after.sortOrder },
          id: { not: taskId },
        },
        orderBy: { sortOrder: 'asc' },
        select: { sortOrder: true },
      });
      newOrder = next
        ? (after.sortOrder + next.sortOrder) / 2
        : after.sortOrder + SORT_GAP;
    }

    await this.prisma.task.update({
      where: { id: taskId },
      data: { sortOrder: newOrder },
    });
    return { id: taskId, sortOrder: newOrder };
  }

  async setAssignees(
    boardId: string,
    taskId: string,
    actorId: string,
    dto: SetAssigneesDto,
  ) {
    const task = await this.prisma.task.findFirst({
      where: { id: taskId, boardId },
      include: { assignees: { include: { user: true } } },
    });
    if (!task) throw new NotFoundException('Task not found');

    await this.assertAssigneesAreMembers(boardId, dto.assigneeIds);

    // The endpoint replaces the whole set, so who actually joined or left is a
    // diff against the previous one — that's what the feed reports.
    const before = new Map(
      task.assignees.map((a) => [
        a.userId,
        { name: a.user.displayName, createdAt: a.createdAt },
      ]),
    );
    const after = new Set(dto.assigneeIds);
    const added = dto.assigneeIds.filter((id) => !before.has(id));
    const removed = [...before.keys()].filter((id) => !after.has(id));

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.taskAssignee.deleteMany({ where: { taskId } });
      await tx.taskAssignee.createMany({
        data: dto.assigneeIds.map((userId) => ({ taskId, userId })),
      });

      const names = new Map(
        [...before].map(([id, entry]) => [id, entry.name] as const),
      );
      if (added.length > 0) {
        const users = await tx.user.findMany({
          where: { id: { in: added } },
          select: { id: true, displayName: true },
        });
        for (const user of users) names.set(user.id, user.displayName);
      }
      for (const [type, ids] of [
        ['MEMBER_ASSIGNED', added],
        ['MEMBER_REMOVED', removed],
      ] as const) {
        for (const memberId of ids) {
          await this.activity.log(tx, {
            boardId,
            type,
            actorId,
            meta: {
              taskId,
              taskTitle: task.title,
              memberId,
              memberName: names.get(memberId) ?? 'Someone',
            },
          });
        }
      }

      // The rows were just rewritten, so their createdAt is the identity of
      // *this* assignment — see the dedupe key note in docs/notifications.md.
      const rows =
        added.length > 0
          ? await tx.taskAssignee.findMany({
              where: { taskId, userId: { in: added } },
              select: { userId: true, createdAt: true },
            })
          : [];

      // Triggers 2 and 3 — only the people whose membership actually changed.
      await this.queueAssignmentNotices(tx, {
        boardId,
        actorId,
        taskId,
        taskTitle: task.title,
        dueDate: task.dueDate,
        assigned: rows,
        unassigned: removed.map((userId) => ({
          userId,
          // The assignment that just ended, so a replayed removal keys the same.
          createdAt: before.get(userId)?.createdAt ?? new Date(0),
        })),
      });

      return tx.task.findUniqueOrThrow({
        where: { id: taskId },
        include: taskInclude,
      });
    });
    return this.toDto(updated);
  }

  /**
   * Triggers 2 and 3. Both sides key on the assignment's own `createdAt`: a
   * genuine unassign-then-reassign is a new row and notifies again, while two
   * concurrent writes can only produce one row and so one email.
   */
  private async queueAssignmentNotices(
    tx: Prisma.TransactionClient,
    input: {
      boardId: string;
      actorId: string;
      taskId: string;
      taskTitle: string;
      dueDate: Date | null;
      assigned: { userId: string; createdAt: Date }[];
      unassigned: { userId: string; createdAt: Date }[];
    },
  ) {
    const assigned = input.assigned.filter((a) => a.userId !== input.actorId);
    const unassigned = input.unassigned.filter(
      (a) => a.userId !== input.actorId,
    );
    if (assigned.length === 0 && unassigned.length === 0) return;

    const actor = await tx.user.findUnique({
      where: { id: input.actorId },
      select: { displayName: true },
    });
    const payload = {
      actorName: actor?.displayName ?? 'Someone',
      taskTitle: input.taskTitle,
      taskId: input.taskId,
      dueDate: input.dueDate?.toISOString() ?? null,
    };

    await this.notifications.queue(tx, [
      ...assigned.map((a) => ({
        boardId: input.boardId,
        userId: a.userId,
        category: 'ASSIGNMENTS' as const,
        template: 'task-assigned',
        dedupeKey: `assign:${input.taskId}:${a.userId}:${a.createdAt.getTime()}`,
        payload,
      })),
      ...unassigned.map((a) => ({
        boardId: input.boardId,
        userId: a.userId,
        category: 'ASSIGNMENTS' as const,
        template: 'task-unassigned',
        dedupeKey: `unassign:${input.taskId}:${a.userId}:${a.createdAt.getTime()}`,
        payload,
      })),
    ]);
  }

  async addChecklistItem(
    boardId: string,
    taskId: string,
    dto: CreateChecklistItemDto,
  ) {
    await this.getOwned(boardId, taskId);
    const last = await this.prisma.checklistItem.aggregate({
      where: { taskId },
      _max: { sortOrder: true },
    });
    return this.prisma.checklistItem.create({
      data: {
        taskId,
        text: dto.text,
        sortOrder: (last._max.sortOrder ?? 0) + SORT_GAP,
      },
    });
  }

  async updateChecklistItem(
    boardId: string,
    taskId: string,
    itemId: string,
    dto: UpdateChecklistItemDto,
  ) {
    await this.assertChecklistItem(boardId, taskId, itemId);
    return this.prisma.checklistItem.update({
      where: { id: itemId },
      data: dto,
    });
  }

  async removeChecklistItem(boardId: string, taskId: string, itemId: string) {
    await this.assertChecklistItem(boardId, taskId, itemId);
    await this.prisma.checklistItem.delete({ where: { id: itemId } });
    return { deleted: true };
  }

  // ── helpers ──────────────────────────────────────────────────────────

  private async getOwned(boardId: string, taskId: string) {
    const task = await this.prisma.task.findFirst({
      where: { id: taskId, boardId },
    });
    if (!task) throw new NotFoundException('Task not found');
    return task;
  }

  private async assertChecklistItem(
    boardId: string,
    taskId: string,
    itemId: string,
  ) {
    const item = await this.prisma.checklistItem.findFirst({
      where: { id: itemId, taskId, task: { boardId } },
    });
    if (!item) throw new NotFoundException('Checklist item not found');
  }

  /** Only people on this board can be handed one of its tasks. */
  private async assertAssigneesAreMembers(boardId: string, userIds: string[]) {
    if (userIds.length === 0) return;
    const members = await this.prisma.membership.findMany({
      where: { boardId, userId: { in: userIds } },
      select: { userId: true },
    });
    if (members.length !== new Set(userIds).size) {
      throw new BadRequestException('All assignees must be board members');
    }
  }

  private async assertGoalInBoard(boardId: string, goalId: string) {
    const goal = await this.prisma.goal.findFirst({
      where: { id: goalId, boardId, archivedAt: null },
    });
    if (!goal) throw new BadRequestException('Unknown goal for this board');
  }

  private async assertEventInBoard(boardId: string, eventId: string) {
    const event = await this.prisma.event.findFirst({
      where: { id: eventId, boardId, archivedAt: null },
    });
    if (!event) throw new BadRequestException('Unknown event for this board');
  }

  private async assertStatusInBoard(boardId: string, statusId: string) {
    const status = await this.prisma.taskStatus.findFirst({
      where: { id: statusId, boardId },
    });
    if (!status) throw new BadRequestException('Unknown status for this board');
  }

  private async defaultStatusId(boardId: string): Promise<string> {
    const status = await this.prisma.taskStatus.findFirst({
      where: { boardId },
      orderBy: { sortOrder: 'asc' },
    });
    if (!status) throw new BadRequestException('Board has no statuses');
    return status.id;
  }

  private toDto = (task: {
    id: string;
    boardId: string;
    title: string;
    priority: string;
    statusId: string;
    dueDate: Date | null;
    sortOrder: number;
    parentTaskId: string | null;
    archivedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    status: { id: string; name: string; color: string; isDone: boolean };
    goal: { id: string; title: string } | null;
    event: {
      id: string;
      title: string;
      type: string;
      startsAt: Date;
    } | null;
    assignees: {
      user: { id: string; displayName: string; avatarUrl: string | null };
    }[];
    checklist?: { id: string; text: string; done: boolean }[];
    subtasks?: {
      id: string;
      archivedAt: Date | null;
      status: { isDone: boolean };
      subtasks?: { archivedAt?: Date | null; status: { isDone: boolean } }[];
    }[];
    _count: { checklist: number };
  }) => ({
    id: task.id,
    boardId: task.boardId,
    title: task.title,
    priority: task.priority,
    statusId: task.statusId,
    status: {
      id: task.status.id,
      name: task.status.name,
      color: task.status.color,
      isDone: task.status.isDone,
    },
    dueDate: task.dueDate,
    sortOrder: task.sortOrder,
    parentTaskId: task.parentTaskId,
    goal: task.goal,
    event: task.event,
    archivedAt: task.archivedAt,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
    assignees: task.assignees.map((a) => ({
      id: a.user.id,
      displayName: a.user.displayName,
      avatarUrl: a.user.avatarUrl,
    })),
    checklist: task.checklist ?? [],
    subtaskCount: visibleSubtasks(task, task.subtasks ?? []).length,
    openSubtaskCount: countOpen(task.subtasks ?? []),
    checklistCount: task._count.checklist,
  });
}
