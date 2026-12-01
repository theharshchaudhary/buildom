// Seeds service categories and a dev admin. Safe to run repeatedly.
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const { ALL_CATEGORY_SEEDS, normalizePhone } = require('@buildom/shared');

const prisma = new PrismaClient();

async function main() {
  for (const [i, c] of ALL_CATEGORY_SEEDS.entries()) {
    await prisma.serviceCategory.upsert({
      where: { slug: c.slug },
      update: {},
      create: { ...c, sortOrder: i },
    });
  }

  const phone = normalizePhone(process.env.SEED_ADMIN_PHONE ?? '9800000000');
  const password = process.env.SEED_ADMIN_PASSWORD ?? 'admin12345';
  await prisma.user.upsert({
    where: { phone },
    update: {},
    create: {
      phone,
      phoneVerifiedAt: new Date(),
      fullName: 'Buildom Admin',
      role: 'ADMIN',
      passwordHash: await bcrypt.hash(password, 12),
    },
  });
  console.log(`Seeded ${ALL_CATEGORY_SEEDS.length} categories and admin ${phone}`);
}

main().finally(() => prisma.$disconnect());
