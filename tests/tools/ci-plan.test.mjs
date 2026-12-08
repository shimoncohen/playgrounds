import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scope, plan } from '../../tools/ci-plan.mjs';

const cli = fileURLToPath(new URL('../../tools/ci-plan.mjs', import.meta.url));

const repo = { all: ['cpp', 'ds', 'net', 'shell'], withTests: ['cpp', 'net', 'shell'] };
const names = jobs => jobs.map(j => j.name);

test('docs-only changes run no test job', () => {
  assert.deepEqual(plan(['docs/a.md', 'README.md', '.claude/skills/x/SKILL.md', '.github/ISSUE_TEMPLATE/bug.yml'], repo), []);
});

test('quest folders and their test folders select that quest', () => {
  assert.deepEqual(scope(['programming/net-quest/app.js', 'tests/cpp/teach.test.mjs', 'docs/x.md']), ['cpp', 'net']);
  assert.deepEqual(scope(['math/track.js', 'math/geometry/content.js']), ['math']);
});

test('shared code, tools, fixtures, config and unknown files select everything', () => {
  for (const f of ['shared/how.js', 'index.html', 'programming/index.html', 'tools/build.py', 'tests/fixtures/shell-corpus.json', 'tests/smoke.mjs', 'tests/tools/x.test.mjs', 'package.json', '.github/workflows/ci.yml', 'commitlint.config.mjs', 'tests/trophy/trophies.test.mjs', 'trophy-room/app.js'])
    assert.equal(scope(['programming/net-quest/app.js', f]), null, f);
});

test('a non-shell quest skips the other quests and every shell-only job, and re-checks the catalog', () => {
  const jobs = plan(['programming/net-quest/app.js'], repo);
  assert.deepEqual(names(jobs), ['engine tests (net, catalog)', 'browser smoke tests (net)']);
  assert.deepEqual(jobs[0].args, ['--test', 'tests/net/*.test.mjs', 'tests/trophy/catalog.test.mjs']);
  assert.deepEqual(jobs[1].args, ['--test-skip-pattern=^(cpp|ds|shell)[- ]', 'tests/smoke.mjs']);
});

test('a quest without an engine test folder gets the catalog check and the browser job', () => {
  const jobs = plan(['programming/ds-quest/app.js'], repo);
  assert.deepEqual(names(jobs), ['engine tests (catalog)', 'browser smoke tests (ds)']);
  assert.deepEqual(jobs[0].args, ['--test', 'tests/trophy/catalog.test.mjs']);
});

test('shell changes add the full course and golden jobs, and the smoke job leaves the course to them', () => {
  const jobs = plan(['programming/shell-quest/engine/interp.js'], repo);
  assert.deepEqual(names(jobs), ['engine tests (shell, catalog)', 'browser smoke tests (shell)', 'shell-quest full course', 'shell-quest golden']);
  assert.deepEqual(jobs[1].args, ['--test-skip-pattern=^(cpp|ds|net)[- ]', '--test-skip-pattern=^shell-quest full course', 'tests/smoke.mjs']);
  assert.deepEqual(jobs[2].args, ['--test-name-pattern=^shell-quest full course', 'tests/smoke.mjs']);
});

test('harbor changes add the harbor golden job', () => {
  const jobs = plan(['programming/harbor-quest/app.js'], { all: ['harbor', 'net'], withTests: ['harbor'] });
  assert.deepEqual(names(jobs).at(-1), 'harbor-quest golden');
  assert.deepEqual(jobs.at(-1).args, ['tests/harbor-golden.mjs']);
  assert.ok(!names(plan(['programming/net-quest/app.js'], repo)).includes('harbor-quest golden'));
});

test('--all runs every suite, split so the course runs once', () => {
  const jobs = plan(null, repo);
  assert.deepEqual(names(jobs), ['engine tests', 'browser smoke tests', 'shell-quest full course', 'shell-quest golden', 'harbor-quest golden']);
  assert.deepEqual(jobs[0].args, ['--run', 'test:engine']);
  assert.deepEqual(jobs[1].args, ['--test-skip-pattern=^shell-quest full course', 'tests/smoke.mjs']);
});

test('a quest with browser suites in its test folder gets a job that runs them, on its own changes and on --all', () => {
  const withMath = { all: ['math', 'net'], withTests: ['math', 'net'], browser: { math: ['tests/math/a.browser.mjs', 'tests/math/b.browser.mjs'] } };
  const job = plan(['math/track.js'], withMath).find(j => j.name === 'math browser tests');
  assert.deepEqual(job, { name: 'math browser tests', args: ['--test', 'tests/math/a.browser.mjs', 'tests/math/b.browser.mjs'], browser: true });
  assert.ok(names(plan(null, withMath)).includes('math browser tests'));
  assert.ok(!names(plan(['programming/net-quest/app.js'], withMath)).includes('math browser tests'));
});

test('the smoke skip pattern catches every way a quest names its tests, and nothing shared', () => {
  const [skip] = plan(['programming/net-quest/app.js'], { all: ['math', 'net', 'shell'], withTests: [] }).at(-1).args;
  const re = new RegExp(skip.replace('--test-skip-pattern=', ''));
  for (const n of ['shell-quest loads cleanly', 'math hub loads cleanly', 'math-algebra: missions open their scene', 'math-arithmetic loads cleanly']) assert.match(n, re, n);
  for (const n of ['net-quest loads cleanly', 'landing page sums Math XP', 'theme button cycles auto, light, dark', 'mathematics']) assert.doesNotMatch(n, re, n);
});

// A throwaway repo holding a copy of the script, so `changed` sees a tree the test controls.
// Its jobs fail (no tests/smoke.mjs), so tests read the `== <job>` lines, never the exit status.
const who = { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', ...who };
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'ci-plan-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...a) => execFileSync('git', a, { cwd: dir, env, encoding: 'utf8' });
  const put = (f, s = 'x') => { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), s); };
  git('init', '-q', '-b', 'main');
  mkdirSync(join(dir, 'tools'));
  copyFileSync(cli, join(dir, 'tools/ci-plan.mjs'));
  put('.gitignore', 'programming/net-quest/ignored.js\n');
  put('programming/net-quest/app.js');
  put('programming/cpp-quest/app.js');
  put('tests/net/a.test.mjs');
  git('add', '.');
  git('commit', '-q', '-m', 'init');
  const run = (...args) => {
    const r = spawnSync(process.execPath, [join(dir, 'tools/ci-plan.mjs'), 'changed', ...args], { cwd: dir, env, encoding: 'utf8' });
    return { ...r, jobs: r.stdout.split('\n').filter(l => l.startsWith('== ')) };
  };
  return { git, put, run, dir };
}

const NET = ['== engine tests (net, catalog)', '== browser smoke tests (net)'];
const CPP = ['== engine tests (catalog)', '== browser smoke tests (cpp)'];

test('changed picks an uncommitted edit', t => {
  const { put, run } = fixture(t);
  put('programming/net-quest/app.js', 'edited');
  assert.deepEqual(run('HEAD').jobs, NET);
});

test('changed picks a staged edit', t => {
  const { put, git, run } = fixture(t);
  put('programming/net-quest/app.js', 'edited');
  git('add', '.');
  assert.deepEqual(run('HEAD').jobs, NET);
});

test('changed picks an untracked file and skips an ignored one', t => {
  const { put, run } = fixture(t);
  put('programming/cpp-quest/new.js');
  put('programming/net-quest/ignored.js');
  assert.deepEqual(run('HEAD').jobs, CPP);
});

test('changed picks commits since a base on another branch', t => {
  const { put, git, run } = fixture(t);
  git('switch', '-q', '-c', 'feature');
  put('programming/net-quest/app.js', 'edited');
  git('commit', '-q', '-am', 'edit');
  assert.deepEqual(run('main').jobs, NET);
});

test('changed picks both quests of a rename', t => {
  const { git, run } = fixture(t);
  git('mv', 'programming/cpp-quest/app.js', 'programming/net-quest/moved.js');
  assert.deepEqual(run('HEAD').jobs, ['== engine tests (net, catalog)', '== browser smoke tests (cpp, net)']);
});

test('changed with no change since the base runs no job and says so', t => {
  const { run } = fixture(t);
  const r = run('HEAD');
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, '');
  assert.equal(r.stderr, 'no test job needed for the changes since HEAD\n');
});

test('changed without a base, or with one git cannot resolve, exits 2', t => {
  const { run } = fixture(t);
  assert.equal(run().status, 2);
  const r = run('no-such-ref-xyz');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /no-such-ref-xyz/);
});

test('changed with a base that shares no history exits 2', t => {
  const { git, run, dir } = fixture(t);
  git('switch', '-q', '--orphan', 'other');
  git('commit', '-q', '--allow-empty', '-m', 'root');
  // The orphan switch removed the tracked script from the tree.
  mkdirSync(join(dir, 'tools'), { recursive: true });
  copyFileSync(cli, join(dir, 'tools/ci-plan.mjs'));
  const r = run('main');
  assert.equal(r.status, 2);
  assert.equal(r.stderr, 'no merge base between main and HEAD\n');
});
