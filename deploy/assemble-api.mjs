// Assembles the API upload for the cPanel host into bundle/api.
// Run after `npm run build:shared` and the API build (CI does both).
//
// The server installs dependencies itself (cloudlinux-selector install-modules), so only
// code and package.json travel. @buildom/shared is a workspace package that isn't on npm.
// It is shipped as dist/node_modules/@buildom/shared: Node looks there first for code in
// dist/, and it stays out of npm. (A file: dependency doesn't work on this host: npm
// links it into the CloudLinux virtualenv with a relative path that points nowhere.)
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const api = path.join(root, 'apps', 'api');
const shared = path.join(root, 'packages', 'shared');
const out = path.join(root, 'bundle', 'api');
const sha = process.env.GITHUB_SHA ?? 'local';

rmSync(out, { recursive: true, force: true });
mkdirSync(path.join(out, 'tmp'), { recursive: true });

cpSync(path.join(api, 'dist'), path.join(out, 'dist'), { recursive: true });
cpSync(path.join(api, 'prisma'), path.join(out, 'prisma'), { recursive: true });
cpSync(path.join(root, 'deploy', 'api-app.js'), path.join(out, 'app.js'));
cpSync(path.join(root, 'deploy', 'api.npmrc'), path.join(out, '.npmrc'));

// Vendored shared package: its build output and a trimmed package.json.
const vendor = path.join(out, 'dist', 'node_modules', '@buildom', 'shared');
cpSync(path.join(shared, 'dist'), path.join(vendor, 'dist'), { recursive: true });
const sharedPkg = JSON.parse(readFileSync(path.join(shared, 'package.json'), 'utf8'));
writeFileSync(
  path.join(vendor, 'package.json'),
  JSON.stringify(
    { name: sharedPkg.name, version: sharedPkg.version, private: true, main: sharedPkg.main, types: sharedPkg.types, dependencies: sharedPkg.dependencies },
    null,
    2,
  ),
);

// Production package.json: runtime dependencies only. The shared package's own
// dependency (zod) is already one of the API's, so it resolves from the server install.
const apiPkg = JSON.parse(readFileSync(path.join(api, 'package.json'), 'utf8'));
const { '@buildom/shared': _shared, ...dependencies } = apiPkg.dependencies;
for (const dep of Object.keys(sharedPkg.dependencies ?? {})) {
  if (!dependencies[dep]) throw new Error(`Shared dependency ${dep} must also be an API dependency`);
}
writeFileSync(
  path.join(out, 'package.json'),
  JSON.stringify({ name: 'buildom-api', version: apiPkg.version, private: true, main: 'app.js', engines: apiPkg.engines, dependencies }, null, 2),
);

// Changing this file is what makes Passenger restart the app.
writeFileSync(path.join(out, 'tmp', 'restart.txt'), `restarted ${sha} at ${new Date().toISOString()}\n`);
console.log(`API bundle ready in ${out}`);
