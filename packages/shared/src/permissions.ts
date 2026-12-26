import type { BoardRole } from './enums';

export const Actions = [
  'task.view',
  'task.create',
  'task.editFields',
  'task.delete',
  'task.changeStatus',
  'task.createSubtask',
  'task.comment',
  'file.upload',
  'link.add',
  'link.manage',
  'member.invite',
  'widget.manage',
  'board.appearance',
  'status.manage',
  'event.manage',
  'show.changeStatus',
  'goal.manage',
  'reminder.manage',
  'focus.manage',
  'archive.view',
  'item.archive',
  'finance.view',
  'finance.create',
  'finance.manage',
  // Starting, nudging and closing availability polls. Answering one is open to
  // whoever was asked; the service checks that, not this map.
  'poll.manage',
  // Saying whether someone else can go to an event, and adding or removing
  // fill-ins there. Anyone says it for themselves; the service checks that.
  'event.people',
] as const;
export type Action = (typeof Actions)[number];

const USER_ACTIONS: ReadonlySet<Action> = new Set<Action>([
  'task.view',
  'task.changeStatus',
  'task.createSubtask',
  'task.comment',
  // Whoever got the set time from the promoter can move the show along, the
  // way anyone can move a task. Renaming statuses and editing the show itself
  // stay with admins ('status.manage', 'event.manage').
  'show.changeStatus',
  'file.upload',
  'link.add',
  // Everyone can browse the archive; only admins can move things in and out
  // of it ('item.archive') or delete them for good.
  'archive.view',
  // Everyone in the band can see the books, and whoever bought the strings is
  // the one holding the receipt. Members may still only change or void
  // expenses they paid for, or entries they logged on the band account;
  // 'finance.manage' (paying members back, anyone's entry) stays with admins.
  'finance.view',
  'finance.create',
]);

export function can(role: BoardRole, action: Action): boolean {
  if (role === 'ADMIN') return true;
  return USER_ACTIONS.has(action);
}
