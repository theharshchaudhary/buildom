// Passenger entry point for the API (cPanel Node.js Selector loads this with require(),
// so it must stay CommonJS).
const { execFileSync } = require("node:child_process");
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

const prismaCli = path.join(__dirname, "node_modules", "prisma", "build", "index.js");

// Hard ceiling on each Prisma step at boot. Without one, a migration waiting on Postgres's
// advisory lock blocks the boot forever: on 2026-09-24 three `migrate deploy` runs sat for
// 9+ hours behind a lock left by one that crashed, each holding process slots, until the
// account hit its ~12-process cap and nothing could start - not even the cPanel terminal.
// A healthy run with nothing pending takes a few seconds. SIGKILL rather than SIGTERM:
// execFileSync still waits for the child to exit after signalling it, so a child that
// ignored SIGTERM would block the boot all the same.
const PRISMA_STEP_TIMEOUT_MS = 60_000;

// The generated client lives in the CloudLinux virtualenv, which deploys never touch -
// only the server's own `npm install` writes there. So a schema change would ship new
// columns and a client that doesn't know about them, and every query using a new field
// would fail at runtime. Regenerating when the schema's hash changes keeps them in step
// without anyone opening a terminal.
function regenerateClientIfSchemaChanged() {
  const schemaPath = path.join(__dirname, "prisma", "schema.prisma");
  if (!fs.existsSync(schemaPath)) return;

  const hash = createHash("sha256").update(fs.readFileSync(schemaPath)).digest("hex");
  const stampPath = path.join(__dirname, "tmp", "prisma-client.stamp");
  const previous = fs.existsSync(stampPath) ? fs.readFileSync(stampPath, "utf8").trim() : "";
  if (previous === hash) return;

  console.log("[deploy] schema changed since the last boot - regenerating the Prisma client");
  execFileSync(process.execPath, [prismaCli, "generate"], {
    cwd: __dirname,
    stdio: "inherit",
    env: process.env,
    timeout: PRISMA_STEP_TIMEOUT_MS,
    killSignal: "SIGKILL",
  });
  fs.mkdirSync(path.dirname(stampPath), { recursive: true });
  fs.writeFileSync(stampPath, hash);
}

try {
  regenerateClientIfSchemaChanged();
} catch (err) {
  console.error("[deploy] prisma generate FAILED - continuing with the existing client:", err.message);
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

// Schema changes are applied here rather than from CI: the server's Postgres only
// listens on localhost, so a GitHub runner can't reach it.
//
// Only when the migrations actually changed, though. Passenger also cold-starts the app
// after idle periods, and `migrate deploy` costs a Node process plus a query engine each
// time - on an account with a hard CloudLinux process cap, that extra fork at spawn time
// is what tipped the apps into "fork: Resource temporarily unavailable". The stamp is
// written only on success, so a failed migration is retried on the next boot.
function migrateIfChanged() {
  const migrationsDir = path.join(__dirname, "prisma", "migrations");
  if (!fs.existsSync(migrationsDir)) return;

  const hash = hashMigrations(migrationsDir);
  const stampPath = path.join(__dirname, "tmp", "prisma-migrations.stamp");
  const previous = fs.existsSync(stampPath) ? fs.readFileSync(stampPath, "utf8").trim() : "";
  if (previous === hash) return;

  execFileSync(process.execPath, [prismaCli, "migrate", "deploy"], {
    cwd: __dirname,
    stdio: "inherit",
    env: process.env,
    timeout: PRISMA_STEP_TIMEOUT_MS,
    killSignal: "SIGKILL",
  });
  fs.mkdirSync(path.dirname(stampPath), { recursive: true });
  fs.writeFileSync(stampPath, hash);
  console.log("[deploy] prisma migrate deploy finished");
}

try {
  migrateIfChanged();
} catch (err) {
  // Booting with an out-of-date schema beats a dead site: existing endpoints keep
  // working, and the failure is visible in the Passenger log.
  console.error("[deploy] prisma migrate deploy FAILED - starting anyway:", err.message);
}

// Seed service categories and the first admin once per seed-file version. The seed is an
// idempotent upsert, but it still costs a Node process, so it is stamp-gated like migrations.
function seedIfChanged() {
  const seedPath = path.join(__dirname, "prisma", "seed.js");
  if (!fs.existsSync(seedPath)) return;
  const hash = createHash("sha256").update(fs.readFileSync(seedPath)).digest("hex");
  const stampPath = path.join(__dirname, "tmp", "seed.stamp");
  const previous = fs.existsSync(stampPath) ? fs.readFileSync(stampPath, "utf8").trim() : "";
  if (previous === hash) return;
  execFileSync(process.execPath, [seedPath], {
    cwd: __dirname,
    stdio: "inherit",
    env: process.env,
    timeout: PRISMA_STEP_TIMEOUT_MS,
    killSignal: "SIGKILL",
  });
  fs.mkdirSync(path.dirname(stampPath), { recursive: true });
  fs.writeFileSync(stampPath, hash);
  console.log("[deploy] seed finished");
}

try {
  seedIfChanged();
} catch (err) {
  console.error("[deploy] seed FAILED - starting anyway:", err.message);
}

require("./dist/main.js");
