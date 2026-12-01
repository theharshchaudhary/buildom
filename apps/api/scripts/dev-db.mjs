// Starts a local Postgres for development without Docker.
// The `embedded-postgres` package downloads Postgres binaries through npm.
// Data lives in apps/api/.pgdata (git-ignored). Stop with Ctrl+C.
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(here, '..', '.pgdata');
const port = Number(process.env.DEV_DB_PORT ?? 5433);

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: 'buildom',
  password: 'buildom',
  port,
  persistent: true,
  // UTF-8 is required for Nepali text; Windows would otherwise default to WIN1252.
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
});

const firstRun = !existsSync(path.join(dataDir, 'PG_VERSION'));
if (firstRun) await pg.initialise();
await pg.start();
if (firstRun) await pg.createDatabase('buildom');

console.log(`Postgres ready on localhost:${port} (db "buildom"). Ctrl+C to stop.`);

const stop = async () => {
  await pg.stop();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
setInterval(() => {}, 1 << 30);
