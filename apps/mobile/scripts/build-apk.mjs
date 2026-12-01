// Builds a standalone release APK on this PC, the same way MiniHR's
// `flutter build apk --release` does: no Expo Go and no Expo account.
//
//   npm run apk -w @buildom/mobile -- --api https://your-api.example.com/api/v1
//
// Needs the Android SDK and a JDK (17+). Defaults match this machine
// (C:\Users\harsh\dev\android-sdk and jdk-21); override with ANDROID_HOME / JAVA_HOME.
// The API address is built into the app, so point it at a server that stays up.
import { execSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const apiIdx = args.indexOf('--api');
const api = apiIdx >= 0 ? args[apiIdx + 1] : process.env.EXPO_PUBLIC_API_URL;
if (!api || !/^https?:\/\/.+\/api\/v1\/?$/.test(api)) {
  console.error('Pass the API address, e.g. --api https://buildom-app-api.loca.lt/api/v1');
  process.exit(1);
}

// Native C++ builds (react-native-worklets, via expo-router) break on Windows when
// paths pass 260 characters, which happens under deep folders like OneDrive.
// Build from a short checkout instead:  git worktree add --detach C:\bd HEAD
if (process.platform === 'win32' && root.length > 40) {
  console.warn(`\nWarning: ${root} is a long path. If the native build fails with "mkdir ... No such file or directory",\n` +
    'build from a short checkout: git worktree add --detach C:\\bd HEAD, then npm ci and npm run apk there.\n');
}

const home = process.env.USERPROFILE ?? process.env.HOME ?? '';
const androidHome = process.env.ANDROID_HOME ?? path.join(home, 'dev', 'android-sdk');
const javaHome = process.env.JAVA_HOME ?? path.join(home, 'dev', 'jdk-21');
for (const [name, dir] of [['Android SDK', androidHome], ['JDK', javaHome]]) {
  if (!existsSync(dir)) {
    console.error(`${name} not found at ${dir}. Set ${name === 'JDK' ? 'JAVA_HOME' : 'ANDROID_HOME'}.`);
    process.exit(1);
  }
}

// android/ is generated from app.json (Continuous Native Generation) and git-ignored.
if (!existsSync(path.join(root, 'android'))) {
  execSync('npx expo prebuild --platform android --no-install', { cwd: root, stdio: 'inherit' });
}
writeFileSync(path.join(root, 'android', 'local.properties'), `sdk.dir=${androidHome.replace(/\\/g, '/')}\n`);

const env = {
  ...process.env,
  ANDROID_HOME: androidHome,
  JAVA_HOME: javaHome,
  PATH: `${path.join(javaHome, 'bin')}${path.delimiter}${process.env.PATH}`,
  EXPO_PUBLIC_API_URL: api.replace(/\/$/, ''),
  NODE_ENV: 'production',
};
// Full path: cmd.exe does not always find gradlew.bat by name (e.g. from a subst drive).
const gradlew = path.join(root, 'android', process.platform === 'win32' ? 'gradlew.bat' : 'gradlew');
const r = spawnSync(`"${gradlew}"`, ['assembleRelease', '-PreactNativeArchitectures=arm64-v8a,armeabi-v7a,x86_64'], {
  cwd: path.join(root, 'android'),
  env,
  stdio: 'inherit',
  shell: true,
});
if (r.status !== 0) process.exit(r.status ?? 1);

const out = path.join(root, 'dist-apk');
mkdirSync(out, { recursive: true });
const apk = path.join(out, 'buildom.apk');
copyFileSync(path.join(root, 'android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk'), apk);
console.log(`\nAPK ready: ${apk}\nAPI: ${env.EXPO_PUBLIC_API_URL}`);
