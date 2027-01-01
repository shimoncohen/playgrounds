// Measures team-course link sizes. Prints numbers only; the doc is written by hand from this output.
// Not a *.test.mjs on purpose: the engine glob must not run it. Run: node tests/courses/measure-sizes.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASE = 'https://shimoncohen.github.io/playgrounds/courses/';
const HASH = '#course=';
const SEED = 20261201;

const fail = msg => { console.error('FAIL: ' + msg); process.exit(1); };
const check = (ok, msg) => { if (!ok) fail(msg); };

// mulberry32: a fixed-seed PRNG so the output never changes between runs.
function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (rnd, chars, n) => Array.from({ length: n }, () => chars[Math.floor(rnd() * chars.length)]).join('');

const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'shared/catalog.js'), 'utf8'), sandbox, { filename: 'shared/catalog.js' });
const quests = sandbox.Catalog.QUESTS.filter(q => q.subject === 'programming');
const sum = xs => xs.reduce((a, b) => a + b, 0);
const chapters = sum(quests.map(q => q.missions.length));
const missions = sum(quests.map(q => sum(q.missions)));
check(quests.length === 10, `expected 10 quests, got ${quests.length}`);
check(chapters === 139, `expected 139 chapters, got ${chapters}`);
check(missions === 899, `expected 899 missions, got ${missions}`);

const byName = Object.fromEntries(quests.map(q => [q.key.replace(/-v1$/, ''), q]));
const whole = name => sum(byName[name].missions);
// Missions lo..hi of 1-based chapter ch that exist in the catalog.
const dsMissions = (ch, lo, hi) => Math.max(0, Math.min(hi, byName['ds-quest'].missions[ch - 1]) - lo + 1);
const total = sum(byName['shell-quest'].missions.slice(0, 8))
  + dsMissions(1, 1, 4) + dsMissions(2, 2, 2) + dsMissions(3, 1, 1) + dsMissions(3, 3, 3) + dsMissions(4, 1, 2)
  + whole('script-quest') + whole('typescript-quest');
check(total === 348, `expected example total 348, got ${total}`);

const FORMAT = { format: 'playgrounds-course', version: 1 };
const example = {
  ...FORMAT, id: 'new-teammate', title: 'New teammate path',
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
const perChapter = [];
for (const q of quests) q.missions.forEach((_, i) => perChapter.push({ quest: q.key.replace(/-v1$/, ''), chapters: String(i + 1) }));
check(perChapter.length === 139, 'one step per chapter must give 139 steps');

const rnd = prng(SEED);
const TEXT = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 ';
const maxTitle = pick(rnd, TEXT, 80);
const maxNote = pick(rnd, TEXT, 500);
check(maxTitle.length === 80 && maxNote.length === 500, 'title and note lengths must be 80 and 500');

const courses = [
  ['Example (8 steps)', example],
  ['Worst case (139 steps)', { ...FORMAT, id: 'worst-case', title: 'Worst case: one step per chapter', steps: perChapter }],
  ['Worst case, maximum text', { ...FORMAT, id: 'worst-case-max', title: maxTitle, note: maxNote, steps: perChapter }],
];

console.log(`Link base: ${BASE}${HASH} (${(BASE + HASH).length} characters of overhead)`);
console.log(`Seed: ${SEED}`);
console.log(`Catalog: ${quests.length} quests, ${chapters} chapters, ${missions} missions; example total ${total}`);
for (const [name, course] of courses) {
  const json = JSON.stringify(course);
  const raw = zlib.deflateRawSync(Buffer.from(json));
  const z = 'z.' + raw.toString('base64url');
  const j = 'j.' + Buffer.from(json).toString('base64url');
  check(zlib.inflateRawSync(Buffer.from(z.slice(2), 'base64url')).toString() === json, `z round trip failed: ${name}`);
  check(Buffer.from(j.slice(2), 'base64url').toString() === json, `j round trip failed: ${name}`);
  const zl = (BASE + HASH + z).length, jl = (BASE + HASH + j).length;
  console.log(`\n## ${name}`);
  console.log(`JSON bytes: ${Buffer.byteLength(json)}`);
  console.log(`deflate-raw bytes: ${raw.length}`);
  console.log(`z. payload length: ${z.length} with prefix, ${z.length - 2} without`);
  console.log(`j. payload length: ${j.length} with prefix, ${j.length - 2} without`);
  console.log(`full z. link length: ${zl} (fits 2000: ${zl <= 2000 ? 'yes' : 'no'})`);
  console.log(`full j. link length: ${jl} (fits 2000: ${jl <= 2000 ? 'yes' : 'no'})`);
}

try {
  const json = Buffer.from(JSON.stringify(example));
  const cs = new CompressionStream('deflate-raw');
  const w = cs.writable.getWriter();
  w.write(json); w.close();
  const out = Buffer.concat(await Array.fromAsync(cs.readable));
  console.log(`\nCompressionStream cross-check (example): ${out.length} bytes vs zlib ${zlib.deflateRawSync(json).length} bytes, equal: ${out.length === zlib.deflateRawSync(json).length ? 'yes' : 'no'}`);
} catch (e) {
  console.log(`\nCompressionStream cross-check skipped: ${e.name}`);
}

console.log('\n--- sample links (not copied into the doc) ---');
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
for (const n of [500, 1500, 3000]) {
  const head = BASE + HASH + 'z.';
  const link = head + pick(rnd, B64, n - head.length);
  check(link.length === n, `sample link length ${link.length} != ${n}`);
  console.log(`\n### ${n} characters`);
  console.log(link);
}
