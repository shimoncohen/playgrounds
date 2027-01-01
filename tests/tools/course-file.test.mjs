import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = f => fs.readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const progressSrc = read('shared/progress.js');

// parseFile lives inside an IIFE, so cut it out by text markers and build it on its own.
function cut(from, to) {
  const a = progressSrc.indexOf(from);
  const b = progressSrc.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error(`shared/progress.js lost the marker "${from}" or "${to}"; update tests/tools/course-file.test.mjs`);
  return progressSrc.slice(a, b);
}
const block = cut('  const APP = KEY', '  const PICK_TYPES') + cut('  function parseFile', '  function restore');
const parseFile = new Function('KEY', block + 'return parseFile;')('shell-quest-v1');

const sandbox = { TextEncoder };
vm.createContext(sandbox);
for (const f of ['shared/catalog.js', 'shared/courses.js']) vm.runInContext(read(f), sandbox, { filename: f });

const course = JSON.stringify({ format: 'playgrounds-course', version: 1, id: 'new-teammate', title: 'New teammate path', steps: [{ quest: 'shell-quest', chapters: '1-8' }] });
const progress = JSON.stringify({ format: 'playgrounds-progress', app: 'shell-quest', version: 1, savedAt: '2026-12-01T00:00:00.000Z', data: { xp: 5, done: { '0.0': true } } });

describe('course and progress files reject each other', () => {
  it('the progress loader rejects a course file', () => {
    assert.throws(() => parseFile(course), { message: "That doesn't look like a playground progress file." });
  });

  it('the progress loader still accepts a real progress file', () => {
    assert.equal(parseFile(progress).app, 'shell-quest');
  });

  it('the course parser rejects a progress file', () => {
    assert.throws(() => sandbox.Courses.parseCourse(progress), { message: 'That is a progress file, not a course file.' });
  });
});
