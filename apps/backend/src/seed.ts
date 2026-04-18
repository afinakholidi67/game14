/**
 * Seed script — creates two test users.
 * Run: bun run db:seed
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const users = [
    { email: 'alice@example.com', nickname: 'Alice', password: 'password123' },
    { email: 'bob@example.com', nickname: 'Bob', password: 'password123' },
  ];

  for (const u of users) {
    const hashed = await bcrypt.hash(u.password, 10);
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: { email: u.email, nickname: u.nickname, password: hashed },
    });
    console.log(`✓ ${user.nickname} (${user.email})`);
  }

  console.log('\nSeed complete. Test credentials: password123');
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
