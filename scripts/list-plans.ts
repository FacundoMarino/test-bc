import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { PrismaClient } from '../src/generated/prisma/client';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

async function main() {
  const plans = await prisma.planCatalog.findMany({
    orderBy: { createdAt: 'asc' },
    select: {
      name: true,
      audience: true,
      price: true,
      contactQuota: true,
      isFeatured: true,
      isActive: true,
      stripePriceId: true,
    },
  });
  console.log(JSON.stringify({ count: plans.length, plans }, null, 2));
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
