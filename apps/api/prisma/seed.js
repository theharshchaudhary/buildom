// Seeds service categories and the first admin. Safe to run repeatedly.
// Runs standalone (`npx prisma db seed`) or in-process from the cPanel boot wrapper
// (deploy/api-app.js), which can't afford to start a separate Node process.
const bcrypt = require('bcryptjs');
// In the cPanel bundle the shared package ships inside dist/node_modules (see deploy/assemble-api.mjs).
let shared;
try {
  shared = require('@buildom/shared');
} catch {
  shared = require('../dist/node_modules/@buildom/shared');
}
const { ALL_CATEGORY_SEEDS, normalizePhone } = shared;

/** @param {import('@prisma/client').PrismaClient} prisma */
async function seed(prisma) {
  for (const [i, c] of ALL_CATEGORY_SEEDS.entries()) {
    await prisma.serviceCategory.upsert({
      where: { slug: c.slug },
      update: {},
      create: { ...c, sortOrder: i },
    });
  }

  const phone = normalizePhone(process.env.SEED_ADMIN_PHONE ?? '9800000000');
  const password = process.env.SEED_ADMIN_PASSWORD ?? 'admin12345';
  if (process.env.NODE_ENV === 'production' && password === 'admin12345') {
    throw new Error('Set SEED_ADMIN_PASSWORD; the dev default is not allowed in production');
  }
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

module.exports = { seed };

if (require.main === module) {
  const { PrismaClient } = require('@prisma/client');
  const prisma = new PrismaClient();
  seed(prisma)
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
