// Passenger entry point for the API (cPanel Node.js Selector loads this with require(),
// so it must stay CommonJS).
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

// Buildom's config.ts reads process.env as soon as it is imported (and checks
// DEMO_ALLOW_CONSOLE_OTP/NODE_ENV), so .env is loaded here first. Real environment
// variables win, which keeps Passenger's NODE_ENV=production in force.
function loadEnvFile() {
  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) return;
  for (const rawLine of fs.readFileSync(envPath, "utf8").split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadEnvFile();

// No child processes at boot, ever. On 2026-12-01 boots that launched the Prisma CLI
// (generate / migrate deploy) were killed by the server mid-run and left the CLI
// processes orphaned for hours, filling the account's ~12-process cap until nothing
// could start. So this wrapper only checks whether the generated client matches the
// schema; regenerating is left to `cloudlinux-selector install-modules`, whose
// @prisma/client postinstall runs `prisma generate` against prisma/schema.prisma.
function warnIfClientOutdated() {
  const schemaPath = path.join(__dirname, "prisma", "schema.prisma");
  // The generated client keeps a copy of the schema it was built from.
  const generatedPath = path.join(__dirname, "node_modules", ".prisma", "client", "schema.prisma");
  if (!fs.existsSync(schemaPath) || !fs.existsSync(generatedPath)) return;
  // Whitespace-insensitive: prisma generate re-aligns columns in its copy.
  const norm = (p) => fs.readFileSync(p, "utf8").replace(/\s+/g, " ").trim();
  if (norm(schemaPath) === norm(generatedPath)) return;
  console.warn(
    "[deploy] prisma/schema.prisma differs from the generated client. Regenerate it in cPanel Terminal:\n" +
      "  cloudlinux-selector install-modules --json --interpreter nodejs --app-root apps/buildom-api",
  );
}

try {
  warnIfClientOutdated();
} catch (err) {
  console.error("[deploy] schema check failed:", err.message);
}

function hashMigrations(dir) {
  const hash = createHash("sha256");
  const walk = (current) => {
    for (const name of fs.readdirSync(current).sort()) {
      const full = path.join(current, name);
      if (fs.statSync(full).isDirectory()) {
        walk(full);
      } else {
        hash.update(path.relative(dir, full));
        hash.update(fs.readFileSync(full));
      }
    }
  };
  walk(dir);
  return hash.digest("hex");
}

function readStamp(name) {
  const p = path.join(__dirname, "tmp", name);
  return fs.existsSync(p) ? fs.readFileSync(p, "utf8").trim() : "";
}
function writeStamp(name, value) {
  fs.mkdirSync(path.join(__dirname, "tmp"), { recursive: true });
  fs.writeFileSync(path.join(__dirname, "tmp", name), value);
}

// Everything below runs INSIDE this process. Buildom's account sits near CloudLinux's
// ~12-process cap with the other apps warm, and on 2026-12-01 even one extra child
// (`prisma migrate deploy`, `node seed.js`) failed with spawnSync EAGAIN. So instead of
// the Prisma CLI, migrations are applied through the Prisma client (its query engine is
// a library loaded in-process), and the seed is called as a function.

// Splits a Prisma-generated migration.sql into statements. Prisma emits plain DDL
// (CREATE TYPE/TABLE/INDEX, ALTER TABLE) ending in ";" at line end, with "--" comments.
function splitSql(sql) {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((chunk) =>
      chunk
        .split(/\r?\n/)
        .filter((line) => !line.trim().startsWith("--"))
        .join("\n")
        .trim(),
    )
    .filter(Boolean);
}

// Migrations renamed after they were deployed: the old name sorted before one it depends on.
const RENAMED = { "20261223120000_channels_referrals_shop_reviews": "20261223121000_channels_referrals_shop_reviews" };

// Applies prisma/migrations/*/migration.sql in order, each in its own transaction,
// recording them in _buildom_migrations. Only touches the database when the migration
// files changed since the last successful run (stamp), so cold boots stay cheap.
async function migrateInProcess(prisma) {
  const dir = path.join(__dirname, "prisma", "migrations");
  if (!fs.existsSync(dir)) return;
  const hash = hashMigrations(dir);
  if (readStamp("migrations-inprocess.stamp") === hash) return;

  await prisma.$executeRawUnsafe(
    'CREATE TABLE IF NOT EXISTS "_buildom_migrations" ("name" TEXT PRIMARY KEY, "applied_at" TIMESTAMPTZ NOT NULL DEFAULT now())',
  );
  for (const [from, to] of Object.entries(RENAMED)) {
    await prisma.$executeRawUnsafe('UPDATE "_buildom_migrations" SET "name" = $2 WHERE "name" = $1', from, to);
  }
  const applied = new Set((await prisma.$queryRawUnsafe('SELECT "name" FROM "_buildom_migrations"')).map((r) => r.name));
  const names = fs
    .readdirSync(dir)
    .filter((n) => fs.existsSync(path.join(dir, n, "migration.sql")))
    .sort();
  for (const name of names) {
    if (applied.has(name)) continue;
    const statements = splitSql(fs.readFileSync(path.join(dir, name, "migration.sql"), "utf8"));
    await prisma.$transaction([
      ...statements.map((sql) => prisma.$executeRawUnsafe(sql)),
      prisma.$executeRawUnsafe('INSERT INTO "_buildom_migrations" ("name") VALUES ($1)', name),
    ]);
    console.log(`[deploy] applied migration ${name} (${statements.length} statements)`);
  }
  writeStamp("migrations-inprocess.stamp", hash);
}

// Seeds categories and the first admin once per seed-file version (idempotent upserts).
async function seedInProcess(prisma) {
  const seedPath = path.join(__dirname, "prisma", "seed.js");
  if (!fs.existsSync(seedPath)) return;
  const hash = createHash("sha256").update(fs.readFileSync(seedPath)).digest("hex");
  if (readStamp("seed.stamp") === hash) return;
  await require(seedPath).seed(prisma);
  writeStamp("seed.stamp", hash);
  console.log("[deploy] seed finished");
}

async function prepareDatabase() {
  const { PrismaClient } = require("@prisma/client");
  const prisma = new PrismaClient();
  try {
    await migrateInProcess(prisma);
  } catch (err) {
    // Booting with an out-of-date schema beats a dead site; the next boot retries.
    console.error("[deploy] migrations FAILED - starting anyway:", err.message);
  }
  try {
    await seedInProcess(prisma);
  } catch (err) {
    console.error("[deploy] seed FAILED - starting anyway:", err.message);
  }
  await prisma.$disconnect().catch(() => {});
}

prepareDatabase()
  .catch((err) => console.error("[deploy] database preparation crashed:", err))
  .finally(() => require("./dist/main.js"));
