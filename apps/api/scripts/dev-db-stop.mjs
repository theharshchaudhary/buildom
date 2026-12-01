// Stops the dev Postgres if it was left running (e.g. the terminal was closed).
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(here, '..', '.pgdata');
if (!existsSync(path.join(dataDir, 'postmaster.pid'))) {
  console.log('Dev Postgres is not running.');
  process.exit(0);
}
const require = createRequire(import.meta.url);
const pkg = `@embedded-postgres/${process.platform === 'win32' ? 'windows' : process.platform}-${process.arch}`;
// The package doesn't export package.json, so walk up from its entry file to find native/bin.
let dir = path.dirname(require.resolve(pkg));
while (!existsSync(path.join(dir, 'native', 'bin')) && path.dirname(dir) !== dir) dir = path.dirname(dir);
const binDir = path.join(dir, 'native', 'bin');
const pgCtl = path.join(binDir, process.platform === 'win32' ? 'pg_ctl.exe' : 'pg_ctl');
execFileSync(pgCtl, ['stop', '-D', dataDir, '-m', 'fast'], { stdio: 'inherit' });
