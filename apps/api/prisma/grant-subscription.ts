/**
 * Grants a Band Wall subscription to people by hand, as a PROMOTIONAL
 * subscription. For the owners of bands that were on the wall before billing,
 * and for comps.
 *
 *   npm run billing:grant -w apps/api -- <email or userId> [...]
 *   npm run billing:grant -w apps/api -- --all
 *   npm run billing:grant -w apps/api -- --all --until 2027-06-30
 *
 * `--all` covers every band owner who isn't subscribed right now, which keeps
 * every existing band open. With no `--until` the grant never ends. Someone
 * who already pays through a store is left alone, so a comp never hides a real
 * subscription.
 *
 * This writes our database only; RevenueCat doesn't know about it. A comp
 * granted in the RevenueCat dashboard instead arrives through the webhook as
 * store PROMOTIONAL and does the same thing (docs/billing.md).
 */
import 'dotenv/config';
// @artist/shared is TypeScript source in a CommonJS package, so Node can't
// see its named exports from this ES module; take the whole module instead.
import shared from '@artist/shared';
import { PrismaClient } from '../generated/prisma/client.js';
import { createPgAdapter } from '../src/prisma/pg-adapter.js';

const { BAND_WALL_PLAN, isPro } = shared;

const prisma = new PrismaClient({ adapter: createPgAdapter() });

function parseArgs(argv: string[]) {
  const ids: string[] = [];
  let all = false;
  let until: Date | null = null;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--all') all = true;
    else if (arg === '--until') {
      until = new Date(`${argv[++i]}T23:59:59Z`);
      if (Number.isNaN(until.getTime()))
        throw new Error('--until wants a date like 2027-06-30');
    } else ids.push(arg);
  }
  if (!all && ids.length === 0)
    throw new Error('Name the people to grant, or pass --all.');
  return { ids, all, until };
}

async function main() {
  const { ids, all, until } = parseArgs(process.argv.slice(2));
  const emails = ids.filter((id) => id.includes('@'));
  const userIds = ids.filter((id) => !id.includes('@'));
  const users = await prisma.user.findMany({
    where: all
      ? { ownedBoards: { some: {} } }
      : { OR: [{ id: { in: userIds } }, { email: { in: emails } }] },
    select: { id: true, email: true, subscription: true },
  });
  const missing = ids.filter(
    (id) => !users.some((u) => u.id === id || u.email === id),
  );
  if (missing.length) console.warn(`No such user: ${missing.join(', ')}`);

  let granted = 0;
  for (const user of users) {
    const sub = user.subscription;
    if (sub && sub.store !== 'PROMOTIONAL' && isPro(sub)) {
      console.log(`skip  ${user.email}: pays via ${sub.store}`);
      continue;
    }
    if (all && isPro(sub)) continue;

    const fields = {
      entitlement: BAND_WALL_PLAN.entitlement,
      status: 'ACTIVE' as const,
      store: 'PROMOTIONAL' as const,
      productId: 'promotional',
      currentPeriodEnd: until,
      willRenew: false,
      isTrial: false,
      revenueCatAppUserId: user.id,
    };
    await prisma.userSubscription.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...fields },
      update: fields,
    });
    granted++;
    console.log(
      `grant ${user.email} until ${until?.toISOString() ?? 'forever'}`,
    );
  }
  console.log(`Granted ${granted} subscription(s).`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
