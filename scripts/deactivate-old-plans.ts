import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import Stripe from 'stripe';
import { PrismaClient } from '../src/generated/prisma/client';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

const OLD_NAMES = new Set([
  'Plan Mensual',
  'Plan Anual',
  'Plan Trimestral',
  'Plan Oro',
  'Plan stripe test',
]);

async function main() {
  const plans = await prisma.planCatalog.findMany({
    where: {
      OR: [
        { name: { in: [...OLD_NAMES] } },
        // fallback: anything that is not the new web catalog names
        {
          name: {
            notIn: [
              'Acceso Estándar',
              'Acceso Premium',
              'Básico Profesional',
              'Profesional Pro',
            ],
          },
        },
      ],
    },
  });

  const stripeKey = process.env.STRIPE_SECRET_KEY;
  const stripe = stripeKey ? new Stripe(stripeKey) : null;

  for (const plan of plans) {
    if (stripe) {
      if (plan.stripePriceId) {
        try {
          await stripe.prices.update(plan.stripePriceId, { active: false });
        } catch (e) {
          console.warn(`Could not archive price ${plan.stripePriceId}`, e);
        }
      }
      if (plan.stripeProductId) {
        try {
          await stripe.products.update(plan.stripeProductId, { active: false });
        } catch (e) {
          console.warn(`Could not archive product ${plan.stripeProductId}`, e);
        }
      }
    }

    const [workerSubs, clientSubs] = await Promise.all([
      prisma.subscription.count({
        where: { planCatalogId: plan.id, isActive: true },
      }),
      prisma.clientSubscription.count({
        where: { planCatalogId: plan.id, isActive: true },
      }),
    ]);

    if (workerSubs + clientSubs > 0) {
      await prisma.planCatalog.update({
        where: { id: plan.id },
        data: { isActive: false },
      });
      console.log(`Deactivated (has subs): ${plan.name}`);
      continue;
    }

    await prisma.planCatalog.delete({ where: { id: plan.id } });
    console.log(`Deleted: ${plan.name}`);
  }

  const remaining = await prisma.planCatalog.findMany({
    select: { name: true, isActive: true, audience: true, price: true },
    orderBy: { name: 'asc' },
  });
  console.log('\nRemaining plans:', JSON.stringify(remaining, null, 2));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
