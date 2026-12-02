/**
 * Queues one diagnostic push and lets the running API's dispatcher pick it up.
 *
 *   npm run push:test -w apps/api             (to the smoke-test account)
 *   PUSH_TEST_EMAIL=me@example.com npm run push:test -w apps/api
 *
 * Proves the whole pipe — outbox row, claim, render, transport — without
 * waiting for a real trigger. The account needs a phone with the app's
 * notifications turned on; with none, the row is SUPPRESSED.
 *
 * The API has to be running, since the dispatcher lives there.
 */
import 'dotenv/config';
import { PrismaClient } from '../generated/prisma/client.js';
import { createPgAdapter } from '../src/prisma/pg-adapter.js';

const prisma = new PrismaClient({ adapter: createPgAdapter() });

async function main() {
  const email = process.env.PUSH_TEST_EMAIL ?? 'elton.salanic@gmail.com';
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user)
    throw new Error(`No user with email ${email} — log in once first.`);

  const membership = await prisma.membership.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: 'asc' },
  });
  if (!membership) throw new Error(`${email} is not a member of any board.`);

  // Unique per run, so repeated tests aren't swallowed by the dedupe index.
  const dedupeKey = `diagnostic:${Date.now()}`;
  await prisma.notificationDelivery.create({
    data: {
      boardId: membership.boardId,
      userId: user.id,
      category: 'MENTIONS',
      channel: 'PUSH',
      template: 'diagnostic',
      dedupeKey,
      payload: { note: `Queued at ${new Date().toISOString()}.` },
    },
  });

  console.log(`Queued ${dedupeKey} for ${email}.`);
  console.log('The API dispatcher sends it within ~10s.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => void prisma.$disconnect());
