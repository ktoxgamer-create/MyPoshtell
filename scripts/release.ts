// npm run release   Publishes version <package.json version> on GitHub:
//   builds the two signed release APKs, tags the commit v<version>, pushes the tag, and creates a GitHub
//   Release with both attached. Bump "version" in package.json first for each new release.
// Signs in to GitHub through git's credential helper, as the user named in the origin URL.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const git = (args: string[], input?: string) =>
  execFileSync('git', args, { cwd: root, encoding: 'utf8', input, stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'inherit'] }).trim();

const version = (JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as { version: string }).version;
const tag = `v${version}`;
const remote = git(['remote', 'get-url', 'origin']);
const m = remote.match(/^https:\/\/(?:([^@/]+)@)?github\.com\/([^/]+)\/([^/]+?)(?:\.git)?$/);
if (!m) throw new Error(`origin is not an https GitHub URL: ${remote}`);
const [, user, owner, repo] = m;

if (git(['status', '--porcelain'])) {
  console.error('Commit your changes first: a release is built from a committed version.');
  process.exit(1);
}
if (git(['ls-remote', '--tags', 'origin', `refs/tags/${tag}`])) {
  console.error(`${tag} is already released. Raise "version" in package.json for a new release.`);
  process.exit(1);
}

execFileSync(process.execPath, [path.join(root, 'scripts', 'build-apk.ts')], { cwd: root, stdio: 'inherit' });
const apks = [`MyPoshtell-${tag}.apk`, `MyPoshtell-Admin-${tag}.apk`].map((f) => path.join(root, 'dist-apk', f));

const cred = git(['credential', 'fill'], `protocol=https\nhost=github.com\n${user ? `username=${user}\n` : ''}\n`);
const token = cred.match(/^password=(.*)$/m)?.[1];
if (!token) throw new Error('No GitHub credentials.');
const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };

git(['tag', tag]);
git(['push', 'origin', 'HEAD', `refs/tags/${tag}`]);

const site = `https://${owner!.toLowerCase()}.github.io/${repo}/`;
const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/releases`, {
  method: 'POST',
  headers,
  body: JSON.stringify({
    tag_name: tag,
    name: `MyPoshtell ${tag}`,
    body: [
      `Android apps **${tag}**. Download the one you need below on the phone, open it, and allow installing from this source.`,
      '',
      `- **Residents and the gate:** \`MyPoshtell-${tag}.apk\``,
      `- **Office, wardens and admins:** \`MyPoshtell-Admin-${tag}.apk\``,
      '',
      `Web app: ${site}`,
      '',
      'Sign in with the username and password the office gave you.',
    ].join('\n'),
  }),
});
if (!res.ok) throw new Error(`Creating the release failed: ${res.status} ${await res.text()}`);
const release = (await res.json()) as { id: number; html_url: string };

for (const apk of apks) {
  const upload = await fetch(
    `https://uploads.github.com/repos/${owner}/${repo}/releases/${release.id}/assets?name=${encodeURIComponent(path.basename(apk))}`,
    {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/vnd.android.package-archive' },
      body: fs.readFileSync(apk),
    },
  );
  if (!upload.ok) throw new Error(`Uploading ${path.basename(apk)} failed: ${upload.status} ${await upload.text()}`);
}
console.log(`\nReleased ${tag}: ${release.html_url}`);
