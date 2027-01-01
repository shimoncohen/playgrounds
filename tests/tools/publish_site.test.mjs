import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const script = resolve('tools/publish_site.sh');
const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
const who = {
  GIT_AUTHOR_NAME: 'Setup', GIT_AUTHOR_EMAIL: 'setup@example.com',
  GIT_COMMITTER_NAME: 'Setup', GIT_COMMITTER_EMAIL: 'setup@example.com',
};

function git(cwd, args, env = {}) {
  return execFileSync(realGit, args, { cwd, encoding: 'utf8', env: { ...process.env, ...env } }).trim();
}

function writeTree(dir, files) {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
}

function makeOrigin(tmp, files = { '.nojekyll': '' }) {
  const origin = join(tmp, 'origin.git');
  const url = `file://${origin}`;
  git(tmp, ['init', '-q', '--bare', origin]);
  const seed = join(tmp, 'seed');
  git(tmp, ['init', '-q', '-b', 'gh-pages', seed]);
  writeTree(seed, files);
  git(seed, ['add', '-A']);
  git(seed, ['commit', '-qm', 'seed'], who);
  git(seed, ['push', '-q', url, 'gh-pages']);
  return { origin, url };
}

function makeSite(tmp, url, { courses = false } = {}) {
  const site = join(tmp, 'site');
  git(tmp, ['init', '-q', '-b', 'main', site]);
  writeTree(site, {
    'index.html': 'hub',
    'shared/a.js': '',
    'programming/code-quest/index.html': 'code',
    'math/index.html': 'math',
    'trophy-room/index.html': 'trophies',
    ...(courses ? { 'courses/index.html': 'courses', 'courses/app.js': '' } : {}),
  });
  git(site, ['add', '-A']);
  git(site, ['commit', '-qm', 'site'], who);
  git(site, ['remote', 'add', 'origin', url]);
  return site;
}

// Like a CI runner: no git identity anywhere, so only the script's own identity applies.
function ciEnv(tmp) {
  return { PATH: process.env.PATH, TMPDIR: process.env.TMPDIR, HOME: tmp, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GITHUB_SHA: 'abc1234' };
}

function publish(tmp, site, args) {
  return spawnSync('bash', [script, ...args], { cwd: site, encoding: 'utf8', env: ciEnv(tmp) });
}

function tree(origin) {
  return git(origin, ['ls-tree', '-r', '--name-only', 'gh-pages']).split('\n');
}

function scratch(t) {
  const tmp = mkdtempSync(join(tmpdir(), 'publish-site-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  return tmp;
}

test('main publishes courses/ when the site has it', (t) => {
  const tmp = scratch(t);
  const { origin, url } = makeOrigin(tmp, { '.nojekyll': '', 'pr-preview/pr-1/index.html': 'kept' });
  const run = publish(tmp, makeSite(tmp, url, { courses: true }), ['main']);

  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /published \(main\)/);
  const files = tree(origin);
  for (const f of ['courses/index.html', 'courses/app.js', 'pr-preview/pr-1/index.html', 'index.html', 'shared/a.js', 'math/index.html']) {
    assert.ok(files.includes(f), `${f} published`);
  }
});

test('main without courses/ publishes exactly the old file set', (t) => {
  const tmp = scratch(t);
  const { origin, url } = makeOrigin(tmp, { '.nojekyll': '', 'courses/old.html': 'stale' });
  const run = publish(tmp, makeSite(tmp, url), ['main']);

  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(tree(origin).sort(), [
    '.nojekyll', 'index.html', 'math/index.html', 'programming/code-quest/index.html', 'shared/a.js', 'trophy-room/index.html',
  ]);
});

test('pr publishes courses/ under the preview folder', (t) => {
  const tmp = scratch(t);
  const { origin, url } = makeOrigin(tmp);
  const run = publish(tmp, makeSite(tmp, url, { courses: true }), ['pr', '9']);

  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /published \(pr 9\)/);
  const files = tree(origin);
  assert.ok(files.includes('pr-preview/pr-9/courses/index.html'));
  assert.ok(files.includes('pr-preview/pr-9/courses/app.js'));
});

test('pr without courses/ still publishes', (t) => {
  const tmp = scratch(t);
  const { origin, url } = makeOrigin(tmp);
  const run = publish(tmp, makeSite(tmp, url), ['pr', '9']);

  assert.equal(run.status, 0, run.stderr);
  const files = tree(origin);
  assert.ok(files.includes('pr-preview/pr-9/index.html'));
  assert.ok(!files.some((f) => f.startsWith('pr-preview/pr-9/courses')));
});

test('the preview filter lists a fixed set of published folders', () => {
  const workflow = readFileSync(resolve('.github/workflows/pr-preview.yml'), 'utf8');
  const paths = [...workflow.matchAll(/^\s+- '([^']+)'$/gm)].map((m) => m[1]);
  for (const entry of ['index.html', 'shared/**', 'programming/**', 'math/**', 'trophy-room/**', 'courses/**', '*-quest/**']) {
    assert.ok(paths.includes(entry), `pr-preview.yml paths is missing ${entry}`);
  }
});

test('a push rejected because another preview landed first is rebased and pushed', (t) => {
  const tmp = mkdtempSync(join(tmpdir(), 'publish-site-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const { origin, url } = makeOrigin(tmp);

  // The rival is another PR's preview, ready to land between our commit and our push.
  const rival = join(tmp, 'rival');
  git(tmp, ['clone', '-q', '-b', 'gh-pages', url, rival]);
  mkdirSync(join(rival, 'pr-preview', 'pr-1'), { recursive: true });
  writeFileSync(join(rival, 'pr-preview', 'pr-1', 'index.html'), 'rival');
  git(rival, ['add', '-A']);
  git(rival, ['commit', '-qm', 'rival preview'], who);

  const site = makeSite(tmp, url);

  const bin = join(tmp, 'bin');
  const mark = join(tmp, 'rival-pushed');
  mkdirSync(bin);
  writeFileSync(join(bin, 'git'), `#!/bin/sh
if [ "$1" = push ] && [ ! -e "${mark}" ]; then
  touch "${mark}"
  "${realGit}" -C "${rival}" push -q origin gh-pages
fi
exec "${realGit}" "$@"
`);
  chmodSync(join(bin, 'git'), 0o755);

  const env = { ...ciEnv(tmp), PATH: `${bin}:${process.env.PATH}` };
  const run = spawnSync('bash', [script, 'pr', '7'], { cwd: site, encoding: 'utf8', env });

  assert.ok(existsSync(mark), 'the rival push should have happened');
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /published \(pr 7\)/);
  assert.match(run.stderr, /push rejected, retrying \(1\)/);
  const files = git(origin, ['ls-tree', '-r', '--name-only', 'gh-pages']).split('\n');
  assert.ok(files.includes('pr-preview/pr-1/index.html'), 'rival preview kept');
  assert.ok(files.includes('pr-preview/pr-7/programming/code-quest/index.html'), 'programming quests published');
  assert.ok(files.includes('pr-preview/pr-7/math/index.html'), 'math section published');
  assert.ok(files.includes('pr-preview/pr-7/trophy-room/index.html'), 'trophy room published');
  assert.equal(git(origin, ['log', '-1', '--format=%an|%cn', 'gh-pages']), 'github-actions[bot]|github-actions[bot]');
});
