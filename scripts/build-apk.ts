// npm run apk   Builds the Android app into dist-apk/MyPoshtell.apk.
//
// Needs Java 17+ and the Android SDK. It looks for them in JAVA_HOME / ANDROID_HOME first, then in
// the folders where they are usually installed (including Android Studio's bundled Java).
// The app talks to the Supabase project named in .env.production.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const win = process.platform === 'win32';
const local = process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData', 'Local');

function firstExisting(candidates: (string | undefined)[], check: (dir: string) => boolean): string | null {
  for (const c of candidates) if (c && fs.existsSync(c) && check(c)) return c;
  return null;
}

/** Newest jdk-NN* folder inside a directory. */
function jdksIn(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((n) => /^jdk-?(1[7-9]|[2-9]\d)/.test(n))
    .sort()
    .reverse()
    .map((n) => path.join(dir, n));
}

const javaBin = (home: string) => path.join(home, 'bin', win ? 'java.exe' : 'java');
const javaHome = firstExisting(
  [
    process.env.JAVA_HOME,
    ...jdksIn(path.join(local, 'Programs')),
    path.join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Android', 'Android Studio', 'jbr'),
    '/Applications/Android Studio.app/Contents/jbr/Contents/Home',
  ],
  (dir) => fs.existsSync(javaBin(dir)),
);
const sdk = firstExisting(
  [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, path.join(local, 'Android', 'Sdk'), path.join(os.homedir(), 'Library', 'Android', 'sdk')],
  (dir) => fs.existsSync(path.join(dir, 'platforms')) || fs.existsSync(path.join(dir, 'cmdline-tools')),
);

if (!javaHome) {
  console.error('Java 17 or newer was not found. Install a JDK (or Android Studio) and/or set JAVA_HOME.');
  process.exit(1);
}
if (!sdk) {
  console.error('The Android SDK was not found. Install Android Studio (or the command-line tools) and/or set ANDROID_HOME.');
  process.exit(1);
}
console.log(`Java:        ${javaHome}\nAndroid SDK: ${sdk}`);

const env = {
  ...process.env,
  JAVA_HOME: javaHome,
  ANDROID_HOME: sdk,
  PATH: `${path.join(javaHome, 'bin')}${path.delimiter}${process.env.PATH}`,
};
const run = (cmd: string, args: string[], cwd = root) => execFileSync(cmd, args, { cwd, env, stdio: 'inherit', shell: win });

run('npx', ['vite', 'build']);
run('npx', ['cap', 'sync', 'android']);
run(win ? 'gradlew.bat' : './gradlew', ['assembleDebug', '--console=plain'], path.join(root, 'android'));

const apk = path.join(root, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
const outDir = path.join(root, 'dist-apk');
fs.mkdirSync(outDir, { recursive: true });
fs.copyFileSync(apk, path.join(outDir, 'MyPoshtell.apk'));
console.log(`\nDone: ${path.join(outDir, 'MyPoshtell.apk')} (${(fs.statSync(apk).size / 1e6).toFixed(1)} MB)`);
