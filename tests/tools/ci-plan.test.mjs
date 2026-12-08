import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { scope, plan } from '../../tools/ci-plan.mjs';

const cli = fileURLToPath(new URL('../../tools/ci-plan.mjs', import.meta.url));
const changed = (...args) => spawnSync(process.execPath, [cli, 'changed', ...args], { encoding: 'utf8' });

const repo = { all: ['cpp', 'ds', 'net', 'shell'], withTests: ['cpp', 'net', 'shell'] };
const names = jobs => jobs.map(j => j.name);
const CATALOG = 'tests/trophy/catalog.test.mjs';
const NAMES_DRIFT = 'tests/courses/names.test.mjs';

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
  assert.deepEqual(jobs[0].args, ['--test', 'tests/net/*.test.mjs', CATALOG, NAMES_DRIFT]);
  assert.deepEqual(jobs[1].args, ['--test-skip-pattern=^(cpp|ds|shell)[- ]', 'tests/smoke.mjs']);
});

test('a quest without an engine test folder gets the catalog check and the browser job', () => {
  const jobs = plan(['programming/ds-quest/app.js'], repo);
  assert.deepEqual(names(jobs), ['engine tests (catalog)', 'browser smoke tests (ds)']);
  assert.deepEqual(jobs[0].args, ['--test', CATALOG, NAMES_DRIFT]);
});

test('a change to one quest chapter file runs the names drift test', () => {
  const jobs = plan(['programming/net-quest/content/ch-1-layers.js'], repo);
  assert.equal(jobs[0].name, 'engine tests (net, catalog)');
  assert.ok(jobs[0].args.includes(NAMES_DRIFT));
  assert.equal(jobs[0].browser, false);
});

test('shell changes add the full course and golden jobs, and the smoke job leaves the course to them', () => {
  const jobs = plan(['programming/shell-quest/engine/interp.js'], repo);
  assert.deepEqual(names(jobs), ['engine tests (shell, catalog)', 'browser smoke tests (shell)', 'shell-quest full course', 'shell-quest golden']);
  assert.deepEqual(jobs[0].args, ['--test', 'tests/shell/*.test.mjs', CATALOG, NAMES_DRIFT]);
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

const withCourses = { all: ['courses', 'cpp', 'ds', 'net', 'shell'], withTests: ['courses', 'cpp', 'net', 'shell'] };

test('the courses folder and its test folder select courses', () => {
  assert.deepEqual(scope(['courses/app.js']), ['courses']);
  assert.deepEqual(scope(['tests/courses/x.test.mjs', 'courses/style.css']), ['courses']);
  assert.deepEqual(scope(['courses/app.js', 'programming/net-quest/app.js']), ['courses', 'net']);
});

test('a courses change runs its engine tests and the catalog, lists the names test only through the glob, and skips every quest smoke test', () => {
  for (const f of ['courses/app.js', 'tests/courses/x.test.mjs']) {
    const jobs = plan([f], withCourses);
    assert.deepEqual(names(jobs), ['engine tests (courses, catalog)', 'browser smoke tests (courses)'], f);
    assert.deepEqual(jobs[0].args, ['--test', 'tests/courses/*.test.mjs', CATALOG], f);
    assert.ok(!jobs[0].args.includes(NAMES_DRIFT), f);
    assert.deepEqual(jobs[1].args, ['--test-skip-pattern=^(cpp|ds|net|shell)[- ]', 'tests/smoke.mjs'], f);
  }
});

test('a courses and quest change lists the names test only through the courses glob', () => {
  const jobs = plan(['courses/app.js', 'programming/net-quest/app.js'], withCourses);
  assert.deepEqual(jobs[0].args, ['--test', 'tests/courses/*.test.mjs', 'tests/net/*.test.mjs', CATALOG]);
});

test('a courses change without a tests/courses folder runs the catalog and names checks', () => {
  const jobs = plan(['courses/app.js'], { ...withCourses, withTests: ['cpp', 'net', 'shell'] });
  assert.deepEqual(names(jobs)[0], 'engine tests (catalog)');
  assert.deepEqual(jobs[0].args, ['--test', CATALOG, NAMES_DRIFT]);
});

test('a quest change skips the courses smoke tests', () => {
  const jobs = plan(['programming/net-quest/app.js'], withCourses);
  assert.deepEqual(names(jobs), ['engine tests (net, catalog)', 'browser smoke tests (net)']);
  assert.deepEqual(jobs[1].args, ['--test-skip-pattern=^(courses|cpp|ds|shell)[- ]', 'tests/smoke.mjs']);
});

test('the shell course patterns still work with courses listed', () => {
  const jobs = plan(['programming/shell-quest/engine/interp.js'], withCourses);
  assert.deepEqual(jobs[1].args, ['--test-skip-pattern=^(courses|cpp|ds|net)[- ]', '--test-skip-pattern=^shell-quest full course', 'tests/smoke.mjs']);
  assert.deepEqual(jobs[2].args, ['--test-name-pattern=^shell-quest full course', 'tests/smoke.mjs']);
  assert.deepEqual(names(plan(null, withCourses)), names(plan(null, repo)));
});

test('the quest skip pattern catches courses tests by their name and nothing else', () => {
  const [skip] = plan(['programming/net-quest/app.js'], { all: ['courses', 'net'], withTests: [] }).at(-1).args;
  const re = new RegExp(skip.replace('--test-skip-pattern=', ''));
  for (const n of ['courses loads a course file', 'courses builder downloads the file']) assert.match(n, re, n);
  for (const n of ['landing page lists Team courses', 'shell-quest full course', 'coursesX']) assert.doesNotMatch(n, re, n);
});

test('changed with no change since the base runs no job and passes', () => {
  const r = changed('HEAD');
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, '');
});

test('changed without a base, or with one git cannot resolve, exits 2', () => {
  assert.equal(changed().status, 2);
  assert.equal(changed('no-such-ref-xyz').status, 2);
});
