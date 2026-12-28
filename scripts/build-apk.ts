// npm run apk             Builds both release apps: dist-apk/MyPoshtell-v<version>.apk for everybody and
//                         dist-apk/MyPoshtell-Admin-v<version>.apk for the office.
// npm run apk -- --debug  Builds debug apps instead (debuggable, signed with the shared debug key).
//
// The admin app gets push notifications if android/app/src/admin/google-services.json exists (see README.md).
//
// Release builds are signed with a private key. The first release build creates one in
// ~/.myposhtell/ and records it in ~/.gradle/gradle.properties. Back that key up: updates to the app
// must be signed with the same key, or phones refuse to install them over the old version.
//
// Needs Java 17+ and the Android SDK. It looks for them in JAVA_HOME / ANDROID_HOME first, then in
// the folders where they are usually installed (including Android Studio's bundled Java).
// The app talks to the Supabase project named in .env.production.

import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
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

const debug = process.argv.includes('--debug');
const version = (JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as { version: string }).version;

const env = {
  ...process.env,
  JAVA_HOME: javaHome,
  ANDROID_HOME: sdk,
  PATH: `${path.join(javaHome, 'bin')}${path.delimiter}${process.env.PATH}`,
};
const run = (cmd: string, args: string[], cwd = root, extraEnv = {}) =>
  execFileSync(cmd, args, { cwd, env: { ...env, ...extraEnv }, stdio: 'inherit', shell: win });

/** Makes the private release key on first use and tells Gradle where it is. */
function ensureReleaseKey() {
  const gradleProps = path.join(os.homedir(), '.gradle', 'gradle.properties');
  const existing = fs.existsSync(gradleProps) ? fs.readFileSync(gradleProps, 'utf8') : '';
  if (/^MYPOSHTELL_RELEASE_STORE_FILE=/m.test(existing)) return;

  const keyDir = path.join(os.homedir(), '.myposhtell');
  const keystore = path.join(keyDir, 'myposhtell-release.jks');
  if (fs.existsSync(keystore)) {
    throw new Error(`${keystore} exists but is not listed in ${gradleProps}. Add its MYPOSHTELL_RELEASE_* settings there.`);
  }
  fs.mkdirSync(keyDir, { recursive: true });
  const password = randomBytes(18).toString('base64url');
  execFileSync(
    path.join(javaHome!, 'bin', win ? 'keytool.exe' : 'keytool'),
    ['-genkeypair', '-keystore', keystore, '-storetype', 'PKCS12', '-alias', 'myposhtell', '-keyalg', 'RSA', '-keysize', '4096',
     '-validity', '10000', '-storepass', password, '-keypass', password, '-dname', 'CN=MyPoshtell'],
    { stdio: 'inherit' },
  );
  fs.mkdirSync(path.dirname(gradleProps), { recursive: true });
  const lines = [
    '',
    '# MyPoshtell release signing key (made by scripts/build-apk.ts). Back up the .jks file and these lines.',
    `MYPOSHTELL_RELEASE_STORE_FILE=${keystore.replaceAll('\\', '/')}`,
    `MYPOSHTELL_RELEASE_STORE_PASSWORD=${password}`,
    'MYPOSHTELL_RELEASE_KEY_ALIAS=myposhtell',
    `MYPOSHTELL_RELEASE_KEY_PASSWORD=${password}`,
    '',
  ];
  fs.appendFileSync(gradleProps, lines.join('\n'));
  console.log(`\nCreated a release signing key: ${keystore}\nIts passwords are in ${gradleProps}. Back up both.\n`);
}

if (!debug) ensureReleaseKey();
// Full path: some Windows setups don't run programs from the current folder by name.
const gradlew = path.join(root, 'android', win ? 'gradlew.bat' : 'gradlew');
const variant = debug ? 'debug' : 'release';
const outDir = path.join(root, 'dist-apk');
fs.mkdirSync(outDir, { recursive: true });

const push = fs.existsSync(path.join(root, 'android', 'app', 'src', 'admin', 'google-services.json'));
if (!push) console.warn('\nandroid/app/src/admin/google-services.json is missing: the admin app is built without push notifications.\n');

// One after the other: both put their web files in the same place. The everybody app goes last, because
// `cap sync` also writes a few tracked Gradle files, which are kept as that app needs them.
for (const app of ['admin', 'resident'] as const) {
  const appEnv = { VITE_APP: app, VITE_PUSH: app === 'admin' && push ? '1' : '' };
  run('npx', ['vite', 'build'], root, appEnv);
  run('npx', ['cap', 'sync', 'android'], root, appEnv);
  const task = `assemble${app === 'admin' ? 'Admin' : 'Resident'}${debug ? 'Debug' : 'Release'}`;
  run(win ? `"${gradlew}"` : gradlew, [task, '--console=plain'], path.join(root, 'android'), appEnv);
  const apk = path.join(root, 'android', 'app', 'build', 'outputs', 'apk', app, variant, `app-${app}-${variant}.apk`);
  const outFile = path.join(outDir, `MyPoshtell${app === 'admin' ? '-Admin' : ''}-v${version}${debug ? '-debug' : ''}.apk`);
  fs.copyFileSync(apk, outFile);
  console.log(`\nDone: ${outFile} (${(fs.statSync(apk).size / 1e6).toFixed(1)} MB)`);
}
