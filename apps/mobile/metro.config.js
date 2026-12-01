// Metro config for the npm-workspaces monorepo.
// @buildom/shared is linked into node_modules from packages/shared. When the
// project is opened through another path (for example a `subst` drive used to
// dodge Windows' 260-character path limit during APK builds), that link still
// points at the original location, so Metro has to watch it explicitly.
const { getDefaultConfig } = require('expo/metro-config');
const fs = require('fs');
const path = require('path');

const config = getDefaultConfig(__dirname);

const extra = [];
try {
  const sharedPkg = require.resolve('@buildom/shared/package.json', { paths: [__dirname] });
  const sharedReal = path.dirname(fs.realpathSync(sharedPkg));
  extra.push(sharedReal);
  // The shared package's own dependencies (e.g. zod) resolve from the real workspace root.
  extra.push(path.join(path.resolve(sharedReal, '..', '..'), 'node_modules'));
} catch {
  // Not resolvable: leave Expo's defaults alone.
}

config.watchFolders = [...new Set([...(config.watchFolders ?? []), ...extra])];
module.exports = config;
