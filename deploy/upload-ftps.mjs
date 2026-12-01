// Uploads a local folder to the cPanel host over FTPS with curl, for deploys from
// this PC when GitHub Actions isn't set up (it needs FTP secrets on the repo).
//
//   node deploy/upload-ftps.mjs bundle/api buildom-api/
//
// Reads the FTPS password from ~/.ssh/ghardera_ftp_password.txt (the shared deploy
// account rooted at ~/apps). Never deletes anything on the server, and never touches
// files that only exist there (.env, .htaccess, uploads/).
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [localDir, remoteDir] = process.argv.slice(2);
if (!localDir || !remoteDir) {
  console.error('Usage: node deploy/upload-ftps.mjs <local-dir> <remote-dir/>');
  process.exit(1);
}
const password = readFileSync(path.join(os.homedir(), '.ssh', 'ghardera_ftp_password.txt'), 'utf8').trim();
const user = 'ghardera-deploy@harshchaudhary.com.np';
const host = '65.109.99.134';

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    // The app's node_modules is the server's virtualenv symlink; never upload over it.
    // dist/node_modules holds the vendored shared package and must ship.
    if (name === 'node_modules' && path.resolve(dir) === path.resolve(localDir)) continue;
    if (statSync(full).isDirectory()) walk(full);
    else files.push(full);
  }
};
walk(localDir);

// tmp/restart.txt goes last: changing it is what makes Passenger restart, so the new
// code must already be in place.
files.sort((a, b) => (a.endsWith('restart.txt') ? 1 : b.endsWith('restart.txt') ? -1 : 0));

let failed = 0;
for (const [i, file] of files.entries()) {
  const rel = path.relative(localDir, file).split(path.sep).join('/');
  const url = `ftp://${host}/${remoteDir.replace(/\/?$/, '/')}${rel}`;
  const r = spawnSync(
    'curl',
    ['-s', '--ssl-reqd', '-k', '--ftp-create-dirs', '-m', '120', '--retry', '2', '--user', `${user}:${password}`, '-T', file, url],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  if (r.status !== 0) {
    failed++;
    console.error(`FAILED ${rel}: ${r.stderr?.toString().trim() || `curl exit ${r.status}`}`);
  } else if ((i + 1) % 20 === 0 || i === files.length - 1) {
    console.log(`uploaded ${i + 1}/${files.length}`);
  }
}
if (failed) {
  console.error(`${failed} file(s) failed`);
  process.exit(1);
}
console.log('done');
