import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const sandbox = { TextEncoder };
vm.createContext(sandbox);
for (const f of ['shared/catalog.js', 'shared/trophies.js', 'shared/courses.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f });
const C = sandbox.Courses;
const CAT = sandbox.Catalog;
const plain = x => JSON.parse(JSON.stringify(x));

const EXAMPLE = {
  format: 'playgrounds-course',
  version: 1,
  id: 'new-teammate',
  title: 'New teammate path',
  steps: [
    { quest: 'shell-quest', chapters: '1-8' },
    { quest: 'ds-quest', chapters: '1', missions: '1-4' },
    { quest: 'ds-quest', chapters: '2', missions: '2' },
    { quest: 'ds-quest', chapters: '3', missions: '1' },
    { quest: 'ds-quest', chapters: '3', missions: '3' },
    { quest: 'ds-quest', chapters: '4', missions: '1-2' },
    { quest: 'script-quest' },
    { quest: 'typescript-quest' },
  ],
};
const resolve = (...steps) => C.resolveCourse(C.parseCourse(JSON.stringify({ ...EXAMPLE, steps })), CAT);
const example = (...extra) => resolve(...EXAMPLE.steps, ...extra);
const quest = key => CAT.QUESTS.find(q => q.key === key);

// Storage stub that records reads and refuses every write.
function store(data) {
  const reads = [];
  const no = () => { throw new Error('storage write'); };
  return { reads, getItem: k => { reads.push(k); return k in data ? JSON.stringify(data[k]) : null; }, setItem: no, removeItem: no, clear: no };
}
const allDone = q => Object.fromEntries(q.missions.flatMap((n, c) => Array.from({ length: n }, (_, m) => [c + q.sep + m, true])));
const seeded = () => ({
  'shell-quest-v1': { done: Object.fromEntries(quest('shell-quest-v1').missions.slice(0, 8).flatMap((n, c) => Array.from({ length: n }, (_, m) => [c + '.' + m, true]))) },
  'ds-quest-v1': { done: { '0.0': true, '0.1': true, '0.4': true, '1.1': true, '2.0': true } },
  'script-quest-v1': { done: { '0-0': true, '0-1': true, '0.2': true } },
});

const flat = (key, text) => plain(C.flatSteps(key, text, CAT));
const DS = n => ({ quest: 'ds-quest', ...n });

test('flat numbers 1-4,7,10,12-14 on DS become steps 2 to 6 exactly', () => {
  assert.deepEqual(flat('ds-quest', '1-4,7,10,12-14'), EXAMPLE.steps.slice(1, 6));
});

test('a run across a chapter boundary splits', () => {
  assert.deepEqual(flat('ds-quest', '4-6'), [DS({ chapters: '1', missions: '4-5' }), DS({ chapters: '2', missions: '1' })]);
});

test('a gap, a repeat and a step backwards start a new step', () => {
  assert.deepEqual(flat('ds-quest', '1,3'), [DS({ chapters: '1', missions: '1' }), DS({ chapters: '1', missions: '3' })]);
  assert.deepEqual(flat('ds-quest', '2,2'), [DS({ chapters: '1', missions: '2' }), DS({ chapters: '1', missions: '2' })]);
  assert.deepEqual(flat('ds-quest', '3,2'), [DS({ chapters: '1', missions: '3' }), DS({ chapters: '1', missions: '2' })]);
});

test('a single mission is written as one number and a whole chapter keeps its range', () => {
  assert.deepEqual(flat('ds-quest', '2'), [DS({ chapters: '1', missions: '2' })]);
  assert.deepEqual(flat('ds-quest', '1-5'), [DS({ chapters: '1', missions: '1-5' })]);
});

test('flat helper errors', () => {
  const err = (key, text, message) => assert.throws(() => C.flatSteps(key, text, CAT), { message }, key + ' ' + text);
  const LOOKS = 'Mission numbers look like 1-4,7,10.';
  for (const bad of ['1,,2', 'abc', '4-1', '', '0', '0-3']) err('ds-quest', bad, LOOKS);
  err('ds-quest', '27', 'Mission 27 is past the end of this quest (it has 26).');
  err('ds-quest', '20-999999', 'Mission 999999 is past the end of this quest (it has 26).');
  err('nope-quest', '1', 'Unknown quest.');
  err('ds-quest-v1', '1', 'Unknown quest.');
  err('math-algebra', '1', 'Unknown quest.');
});

test('skip counts are 0,0,2,4,5,5,0,0', () => {
  assert.deepEqual(plain(example().steps.map(s => s.skip)), [0, 0, 2, 4, 5, 5, 0, 0]);
});

test('a repeated step has skip 0', () => {
  assert.equal(example(EXAMPLE.steps[1]).steps[8].skip, 0);
});

test('an unavailable earlier step covers nothing', () => {
  const r = resolve(DS({ chapters: '1', missions: '1-9' }), DS({ chapters: '2', missions: '2' }));
  assert.deepEqual(plain(r.steps.map(s => [s.available, s.skip])), [[false, 0], [true, 6]]);
});

test('empty saves give 0 of 348 and next at step 1', () => {
  const p = plain(C.progress(example(), store({})));
  assert.equal(p.done, 0);
  assert.equal(p.total, 348);
  assert.deepEqual(p.next, { step: 0, chapter: 0, mission: 0 });
  assert.deepEqual(p.steps[0].open, { chapter: 0, mission: 0 });
});

test('seeded saves give 65 of 348 and next at DS chapter 1 mission 3', () => {
  const p = plain(C.progress(example(), store(seeded())));
  assert.equal(p.done, 65);
  assert.equal(p.total, 348);
  assert.deepEqual(p.next, { step: 1, chapter: 0, mission: 2 });
  assert.deepEqual(p.steps.map(s => s.done), [59, 2, 1, 1, 0, 0, 2, 0]);
  assert.deepEqual(p.steps.map(s => s.total), [59, 4, 1, 1, 1, 2, 166, 114]);
});

test('each step gets its open target', () => {
  const p = plain(C.progress(example(), store(seeded())));
  assert.deepEqual(p.steps.map(s => s.open), [
    { chapter: 0, mission: 0 }, { chapter: 0, mission: 2 }, { chapter: 1, mission: 1 }, { chapter: 2, mission: 0 },
    { chapter: 2, mission: 2 }, { chapter: 3, mission: 0 }, { chapter: 0, mission: 2 }, { chapter: 0, mission: 0 },
  ]);
});

test('a repeated step does not change the totals', () => {
  const p = plain(C.progress(example(EXAMPLE.steps[1]), store(seeded())));
  assert.equal(p.total, 348);
  assert.equal(p.done, 65);
  assert.equal(p.steps[8].done, 2);
});

test('an unavailable step is skipped by next and left out of the total', () => {
  const r = resolve(DS({ chapters: '1', missions: '1-9' }), DS({ chapters: '1', missions: '2' }));
  const p = plain(C.progress(r, store({})));
  assert.deepEqual(p.steps[0], { done: 0, total: 0, open: null });
  assert.deepEqual(p.next, { step: 1, chapter: 0, mission: 1 });
  assert.equal(p.total, 1);
  const chapter7 = plain(C.progress(resolve(DS({ chapters: '7' }), DS({ chapters: '1', missions: '2' })), store({})));
  assert.deepEqual(chapter7.next, { step: 1, chapter: 0, mission: 1 });
});

test('with all 348 done next is null', () => {
  const data = {};
  for (const k of ['shell-quest-v1', 'ds-quest-v1', 'script-quest-v1', 'typescript-quest-v1']) data[k] = { done: allDone(quest(k)) };
  const r = example();
  const p = plain(C.progress(r, store(data)));
  assert.equal(p.done, 348);
  assert.equal(p.next, null);
  assert.deepEqual(p.steps.map(s => s.open), plain(r.steps).map(s => ({ chapter: s.units[0][0], mission: s.units[0][1] })));
});

test('a course with no steps has total 0 and next null', () => {
  assert.deepEqual(plain(C.progress(C.resolveCourse({ steps: [] }, CAT), store({}))), { done: 0, total: 0, steps: [], next: null });
});

test('progress reads only the used quests and never writes', () => {
  const s = store(seeded());
  C.progress(example(), s);
  assert.deepEqual([...s.reads].sort(), ['ds-quest-v1', 'script-quest-v1', 'shell-quest-v1', 'typescript-quest-v1']);
});

test('atHash is 1-based', () => {
  assert.equal(C.atHash({ chapter: 1, mission: 0 }), '#at=2.1');
  assert.equal(C.atHash({ chapter: 0, mission: 2 }), '#at=1.3');
});
