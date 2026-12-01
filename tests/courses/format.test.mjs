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
const text = o => JSON.stringify(o);
const withSteps = (...steps) => ({ ...EXAMPLE, steps });
const parse = o => plain(C.parseCourse(typeof o === 'string' ? o : text(o)));
const total = steps => C.resolveCourse(C.parseCourse(text(withSteps(...steps))), sandbox.Catalog).total;
const resolve = o => C.resolveCourse(C.parseCourse(text(o)), sandbox.Catalog);

test('the parser accepts the example course and resolves 348 missions', () => {
  assert.deepEqual(parse(EXAMPLE), EXAMPLE);
  const r = resolve(EXAMPLE);
  assert.equal(r.total, 348);
  assert.deepEqual(plain(r.steps.map(s => s.units.length)),[59, 4, 1, 1, 1, 2, 166, 114]);
  assert.deepEqual(plain(r.steps[2].units), [[1, 1]]);
  assert.equal(r.steps.every(s => s.available && s.reason === null), true);
});

const step = (extra, i = 1) => withSteps(...Array.from({ length: i - 1 }, () => ({ quest: 'ds-quest' })), { quest: 'ds-quest', ...extra });
const REJECTS = [
  ['not JSON', '{nope', "That file isn't valid JSON."],
  ['JSON null', 'null', "That doesn't look like a team course file."],
  ['wrong format', text({ ...EXAMPLE, format: 'other' }), "That doesn't look like a team course file."],
  ['progress file', text({ ...EXAMPLE, format: 'playgrounds-progress' }), 'That is a progress file, not a course file.'],
  ['version 2', text({ ...EXAMPLE, version: 2 }), 'This course was made with a newer version of the playgrounds.'],
  ['version 99', text({ ...EXAMPLE, version: 99 }), 'This course was made with a newer version of the playgrounds.'],
  ['version 0', text({ ...EXAMPLE, version: 0 }), 'The course file has an unknown version.'],
  ['version 1.5', text({ ...EXAMPLE, version: 1.5 }), 'The course file has an unknown version.'],
  ['version "1"', text({ ...EXAMPLE, version: '1' }), 'The course file has an unknown version.'],
  ['version missing', text({ ...EXAMPLE, version: undefined }), 'The course file has an unknown version.'],
  ['id too short', text({ ...EXAMPLE, id: 'ab' }), 'The course id must be 3 to 40 lowercase letters, digits or hyphens.'],
  ['id upper case', text({ ...EXAMPLE, id: 'Abc' }), 'The course id must be 3 to 40 lowercase letters, digits or hyphens.'],
  ['id too long', text({ ...EXAMPLE, id: 'a'.repeat(41) }), 'The course id must be 3 to 40 lowercase letters, digits or hyphens.'],
  ['id missing', text({ ...EXAMPLE, id: undefined }), 'The course id must be 3 to 40 lowercase letters, digits or hyphens.'],
  ['title missing', text({ ...EXAMPLE, title: undefined }), 'The course needs a title.'],
  ['title not text', text({ ...EXAMPLE, title: 5 }), 'The course needs a title.'],
  ['title blank', text({ ...EXAMPLE, title: '   ' }), 'The course needs a title.'],
  ['title too long', text({ ...EXAMPLE, title: 'a'.repeat(81) }), 'The title can be at most 80 characters.'],
  ['note not text', text({ ...EXAMPLE, note: 5 }), 'The note must be text.'],
  ['note null', text({ ...EXAMPLE, note: null }), 'The note must be text.'],
  ['note too long', text({ ...EXAMPLE, note: 'a'.repeat(501) }), 'The note can be at most 500 characters.'],
  ['steps missing', text({ ...EXAMPLE, steps: undefined }), 'The course needs a list of steps.'],
  ['steps not an array', text({ ...EXAMPLE, steps: {} }), 'The course needs a list of steps.'],
  ['no steps', text(withSteps()), 'A course needs at least one step.'],
  ['no steps after a bad title', text({ ...EXAMPLE, title: '', steps: [] }), 'The course needs a title.'],
  ['too many steps', text({ ...EXAMPLE, steps: Array.from({ length: 201 }, () => ({ quest: 'ds-quest' })) }), 'A course can have at most 200 steps.'],
  ['step null', text(withSteps({ quest: 'ds-quest' }, null)), 'Step 2 is not a valid step.'],
  ['step an array', text(withSteps([])), 'Step 1 is not a valid step.'],
  ['step text', text(withSteps('ds-quest')), 'Step 1 is not a valid step.'],
  ['quest missing', text(withSteps({ chapters: '1' })), 'Step 1 needs a quest.'],
  ['quest empty', text(withSteps({ quest: '' })), 'Step 1 needs a quest.'],
  ['quest not text', text(withSteps({ quest: 3 })), 'Step 1 needs a quest.'],
  ['chapters not text', text(step({ chapters: 3 }, 2)), 'Step 2: chapters must look like "3" or "1-8".'],
  ['chapters junk', text(step({ chapters: 'abc' })), 'Step 1: chapters must look like "3" or "1-8".'],
  ['chapters empty', text(step({ chapters: '' })), 'Step 1: chapters must look like "3" or "1-8".'],
  ['chapters a list', text(step({ chapters: '1,2' })), 'Step 1: chapters must look like "3" or "1-8".'],
  ['chapters over 6 digits', text(step({ chapters: '1234567' })), 'Step 1: chapters must look like "3" or "1-8".'],
  ['chapters backwards', text(step({ chapters: '5-2' })), 'Step 1: chapters must look like "3" or "1-8".'],
  ['missions not text', text(step({ chapters: '1', missions: 2 })), 'Step 1: missions must look like "2" or "1-4,7".'],
  ['missions junk', text(step({ chapters: '1', missions: '1,,2' })), 'Step 1: missions must look like "2" or "1-4,7".'],
  ['missions backwards', text(step({ chapters: '1', missions: '4-1' })), 'Step 1: missions must look like "2" or "1-4,7".'],
  ['missions backwards in a later range', text(step({ chapters: '1', missions: '1-2,5-3' })), 'Step 1: missions must look like "2" or "1-4,7".'],
  ['missions without chapters', text(step({ missions: '1' })), 'Step 1: missions work only with a single chapter.'],
  ['missions with a chapter range', text(step({ chapters: '1-2', missions: '1' })), 'Step 1: missions work only with a single chapter.'],
];
test('the parser rejects each structural problem with its own message', async t => {
  for (const [name, input, message] of REJECTS) {
    await t.test(name, () => assert.throws(() => C.parseCourse(input), { message }));
  }
});

test('the file cap counts bytes', () => {
  const big = 'That file is too big (over 64 KB).';
  assert.throws(() => C.parseCourse('é'.repeat(40000)), { message: big });
  const json = text(EXAMPLE);
  const exact = json + ' '.repeat(65536 - json.length);
  assert.equal(new TextEncoder().encode(exact).length, 65536);
  assert.equal(parse(exact).id, 'new-teammate');
  assert.throws(() => C.parseCourse(exact + ' '), { message: big });
});

test('title, note and step caps hold at the limit and fail one over', () => {
  assert.equal(parse({ ...EXAMPLE, title: 'a'.repeat(80) }).title.length, 80);
  assert.equal(parse({ ...EXAMPLE, note: 'a'.repeat(500) }).note.length, 500);
  assert.equal(parse({ ...EXAMPLE, steps: Array.from({ length: 200 }, () => ({ quest: 'ds-quest' })) }).steps.length, 200);
  assert.throws(() => C.parseCourse(text({ ...EXAMPLE, title: 'a'.repeat(81) })), { message: 'The title can be at most 80 characters.' });
  assert.throws(() => C.parseCourse(text({ ...EXAMPLE, note: 'a'.repeat(501) })), { message: 'The note can be at most 500 characters.' });
  assert.throws(() => C.parseCourse(text({ ...EXAMPLE, steps: Array.from({ length: 201 }, () => ({ quest: 'ds-quest' })) })), { message: 'A course can have at most 200 steps.' });
});

test('unknown fields are dropped', () => {
  const c = parse({ ...EXAMPLE, extra: 1, note: 'hi', steps: [{ quest: 'ds-quest', chapters: '1', missions: '2', color: 'red' }] });
  assert.deepEqual(c, { format: 'playgrounds-course', version: 1, id: 'new-teammate', title: 'New teammate path', note: 'hi', steps: [{ quest: 'ds-quest', chapters: '1', missions: '2' }] });
});

const UNAVAILABLE = [
  ['chapter 7 of DS', { quest: 'ds-quest', chapters: '7' }],
  ['chapter 0', { quest: 'ds-quest', chapters: '0' }],
  ['mission out of range in a valid chapter', { quest: 'ds-quest', chapters: '1', missions: '1-9' }],
  ['mission 0', { quest: 'ds-quest', chapters: '1', missions: '0' }],
  ['huge chapter range checked without expanding', { quest: 'ds-quest', chapters: '1-999999' }],
  ['huge mission range checked without expanding', { quest: 'ds-quest', chapters: '1', missions: '1-999999' }],
  ['unknown quest', { quest: 'no-such-quest' }],
  ['quest given with -v1 suffix', { quest: 'shell-quest-v1' }],
  ['math key', { quest: 'math-algebra' }],
];
test('unavailable steps are kept, marked, and left out of the total', async t => {
  for (const [name, bad] of UNAVAILABLE) {
    await t.test(name, () => {
      const r = C.resolveCourse(C.parseCourse(text({ ...EXAMPLE, steps: [...EXAMPLE.steps, bad] })), sandbox.Catalog);
      assert.equal(r.total, 348);
      const last = r.steps[8];
      assert.equal(last.available, false);
      assert.equal(last.reason, 'not available in this version');
      assert.deepEqual(plain(last.units), []);
      assert.deepEqual(plain(last.step), bad);
      assert.equal(r.steps.length, 9);
    });
  }
});

test('a partly valid mission list makes the whole step unavailable', () => {
  assert.equal(total([{ quest: 'ds-quest', chapters: '1', missions: '1-2,9' }]), 0);
});

test('missions are listed in quest order without duplicates', () => {
  const r = C.resolveCourse(C.parseCourse(text(withSteps({ quest: 'ds-quest', chapters: '2', missions: '3,1-2,2' }))), sandbox.Catalog);
  assert.deepEqual(plain(r.steps[0].units), [[1, 0], [1, 1], [1, 2]]);
});
