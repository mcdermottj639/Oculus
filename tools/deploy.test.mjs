import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./deploy.sh', import.meta.url));

test('retire and release both leave only a safe bookmark in the legacy lab', (t) => {
  // No network, owner checkout, configured remote or inherited Git credentials.
  const cwd = mkdtempSync(join(tmpdir(), 'spatial-bookmark-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const env = { PATH: process.env.PATH, HOME: cwd, GIT_CONFIG_NOSYSTEM: '1', GIT_ALLOW_PROTOCOL: 'file' };
  function run(cmd, ...args) {
    return execFileSync(cmd, args, { cwd, env, stdio: 'pipe', encoding: 'utf8' }).trim();
  }
  const git = (...args) => run('git', ...args);
  const deploy = (...args) => run('bash', script, ...args);
  const remote = (...args) => git('--git-dir=remote.git', ...args);
  const head = () => remote('rev-parse', 'gh-pages');
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.invalid');
  git('init', '-q', '--bare', 'remote.git');
  git('remote', 'add', 'origin', join(cwd, 'remote.git'));
  mkdirSync(join(cwd, 'src'));
  writeFileSync(join(cwd, 'src/main.js'), 'export const value = 1');
  writeFileSync(join(cwd, 'index.html'), '<script src="src/main.js"></script>');
  git('add', 'index.html', 'src');
  git('commit', '-qm', 'Live source');
  git('push', '-q', 'origin', 'main');
  git('checkout', '-qb', 'old-pages');
  mkdirSync(join(cwd, 'lab'));
  writeFileSync(join(cwd, 'lab/index.html'), 'old preview');
  writeFileSync(join(cwd, 'lab/obsolete.js'), 'old app');
  git('add', 'lab');
  git('commit', '-qm', 'Previous pages');
  git('push', '-q', 'origin', 'HEAD:gh-pages');
  const initial = head();
  for (const args of [[], ['--lab'], ['--production', '--retire-lab']])
    assert.throws(() => deploy(...args), { status: 2 });
  assert.equal(head(), initial);
  deploy('--retire-lab');
  const retired = head();
  const paths = () => remote('ls-tree', '-r', '--name-only', 'gh-pages', 'lab');
  assert.equal(paths(), 'lab/index.html');
  assert.equal(remote('diff', '--name-only', initial, retired, '--', '.', ':(exclude)lab/**'), '');
  const bookmark = () => remote('show', 'gh-pages:lab/index.html');
  const html = bookmark();
  assert.match(html, /Test apps → Spatial HQ/);
  assert.match(html, /href="\.\.\/">Open live Spatial HQ/);
  assert.doesNotMatch(html, /<script|https?:|storage|\.js\b|iframe|refresh/i);
  deploy('--retire-lab');
  assert.equal(head(), retired);
  deploy('--production');
  assert.match(remote('show', 'gh-pages:index.html'), /main\.js\?v=/);
  assert.equal(paths(), 'lab/index.html');
  assert.equal(bookmark(), html);
  assert.equal(git('show', 'HEAD:lab/index.html'), 'old preview');
});
