
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../src/generated/prisma/client';

const connectionString = process.env.DATABASE_URL;
const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();

if (!connectionString) {
  throw new Error('DATABASE_URL is not configured');
}

if (!adminEmail) {
  throw new Error('ADMIN_EMAIL is not configured');
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  const admin = await prisma.user.findUnique({
    where: { email: adminEmail },
    select: {
      id: true,
      email: true,
      role: true,
      isActive: true,
    },
  });

  if (!admin) {
    throw new Error('Admin account not found. Register the account first.');
  }

  await prisma.user.update({
    where: { id: admin.id },
    data: {
      role: 'ADMIN',
      isActive: true,
    },
  });

  console.log(`Admin role assigned successfully to ${admin.email}`);
}

main()
  .catch((error) => {
    console.error('Admin seed failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
