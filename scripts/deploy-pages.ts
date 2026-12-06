// npm run deploy   Builds the web app and publishes it to the gh-pages branch (GitHub Pages).
// It force-pushes one fresh commit, so the branch only ever holds the current site.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const git = (args: string[], cwd = root) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const run = (cmd: string, args: string[]) => execFileSync(cmd, args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });

const remote = git(['remote', 'get-url', 'origin']);
const name = git(['config', 'user.name']);
const email = git(['config', 'user.email']);
const rev = git(['rev-parse', '--short', 'HEAD']);
const dirty = git(['status', '--porcelain']) !== '';

run('npx', ['vite', 'build']);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'myposhtell-pages-'));
try {
  fs.cpSync(path.join(root, 'web', 'dist'), dir, { recursive: true });
  fs.writeFileSync(path.join(dir, '.nojekyll'), '');
  git(['init', '-q', '-b', 'gh-pages'], dir);
  git(['config', 'user.name', name], dir);
  git(['config', 'user.email', email], dir);
  git(['config', 'core.autocrlf', 'false'], dir);
  git(['add', '-A'], dir);
  git(['commit', '-q', '-m', `Deploy web app (${rev}${dirty ? ' + local changes' : ''})`], dir);
  execFileSync('git', ['push', '-f', remote, 'gh-pages'], { cwd: dir, stdio: 'inherit' });
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}

const m = remote.match(/github\.com[/:]([^/]+)\/([^/.]+)/);
console.log(m ? `\nPublished: https://${m[1]!.toLowerCase()}.github.io/${m[2]}/ (live in about a minute)` : '\nPublished to gh-pages.');
