import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHAPTERS } from '../trophy/chapters.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const plain = x => JSON.parse(JSON.stringify(x));

const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(read('shared/catalog.js'), sandbox, { filename: 'shared/catalog.js' });
vm.runInContext(read('shared/catalog-names.js'), sandbox, { filename: 'shared/catalog-names.js' });
const QUESTS = plain(sandbox.Catalog.QUESTS.filter(q => q.subject === 'programming'));
const NAMES = plain(sandbox.CatalogNames);

const TIER_FILES = {
  'script-quest-v1': { file: 'programming/script-quest/tiers.js', ns: 'SCQ' },
  'typescript-quest-v1': { file: 'programming/typescript-quest/tiers.js', ns: 'TSQ' },
  'shell-quest-v1': { file: 'programming/shell-quest/content/tiers.js', ns: 'SQ' },
  'harbor-quest-v1': { file: 'programming/harbor-quest/content/tiers.js', ns: 'HQ' },
};

function declaredTiers({ file, ns }) {
  const sb = { SCQ: { CH: [] }, TSQ: { CH: [] }, HQ: { CH: [] }, Tiers: { create: cfg => cfg } };
  sb.window = sb;
  vm.createContext(sb);
  try {
    vm.runInContext(read(file), sb, { filename: file });
  } catch (e) {
    assert.fail(`${file} threw under the Tiers stub: ${e.message}`);
  }
  const list = sb[ns] && sb[ns].tiers && sb[ns].tiers.tiers;
  assert.ok(Array.isArray(list) && list.length > 0, `${file}: ${ns}.tiers.tiers is not a non-empty list`);
  return plain(list).map(t => ({ id: t.id, name: t.name }));
}

function realData() {
  const chapters = {};
  for (const q of QUESTS) chapters[q.key] = plain(CHAPTERS[q.key]()).map(c => ({ name: c.name, tier: c.tier }));
  const tiers = {};
  for (const [key, f] of Object.entries(TIER_FILES)) tiers[key] = declaredTiers(f);
  return { chapters, tiers };
}

const sameSet = (a, b) => [...a].sort().join('|') === [...b].sort().join('|');

// Returns problem strings; each names the quest, the 1-based chapter and the expected and actual values.
function drift(names, real, quests) {
  const out = [];
  const catalogKeys = quests.map(q => q.key);
  if (!sameSet(Object.keys(names.chapters), catalogKeys)) {
    out.push(`chapters keys: expected ${catalogKeys.join(',')}, got ${Object.keys(names.chapters).join(',')}`);
  }
  for (const q of quests) {
    const list = names.chapters[q.key];
    const rc = real.chapters[q.key];
    if (!list) continue;
    if (list.length !== rc.length || list.length !== q.missions.length) {
      out.push(`${q.key}: chapter count expected ${rc.length} (catalog ${q.missions.length}), got ${list.length} names`);
    }
    rc.forEach((c, i) => {
      const got = list[i];
      if (got !== c.name) {
        out.push(`${q.key} chapter ${i + 1}: name expected ${JSON.stringify(c.name)}, got ${JSON.stringify(got)}`);
      }
    });
  }
  if (!sameSet(Object.keys(names.tiers), Object.keys(real.tiers))) {
    out.push(`tiers keys: expected ${Object.keys(real.tiers).join(',')}, got ${Object.keys(names.tiers).join(',')}`);
  }
  for (const [key, declared] of Object.entries(real.tiers)) {
    const got = names.tiers[key];
    if (!got) continue;
    const rc = real.chapters[key];
    const want = declared.map(t => `${t.id}:${t.name}`).join(',');
    const have = got.map(t => `${t.id}:${t.label}`).join(',');
    if (want !== have) out.push(`${key}: tier ids and labels expected ${want}, got ${have}`);
    const seen = new Array(rc.length).fill(0);
    declared.forEach((t, i) => {
      const at = rc.map((c, n) => (c.tier === t.id ? n + 1 : 0)).filter(Boolean);
      const first = at[0], last = at[at.length - 1];
      if (at.length && last - first + 1 !== at.length) out.push(`${key} tier ${t.id}: chapters ${at.join(',')} are not one contiguous run`);
      const g = got[i];
      if (g && (g.first !== first || g.last !== last)) {
        out.push(`${key} tier ${t.id}: range expected ${first}-${last}, got ${g.first}-${g.last}`);
      }
      if (g) for (let n = g.first; n <= g.last; n++) if (n >= 1 && n <= rc.length) seen[n - 1]++;
    });
    seen.forEach((n, i) => {
      if (n !== 1) out.push(`${key} chapter ${i + 1}: covered by ${n} tier ranges, expected 1`);
    });
  }
  return out;
}

const REAL = realData();
const run = (names = NAMES, real = REAL) => drift(names, real, QUESTS);

test('names file loads in an empty context and adds only CatalogNames', () => {
  const sb = vm.createContext({});
  vm.runInContext(read('shared/catalog-names.js'), sb, { filename: 'shared/catalog-names.js' });
  assert.deepEqual(Object.keys(sb), ['CatalogNames']);
});

test('names match the real chapter names of all ten quests', () => {
  assert.deepEqual(run(), []);
  assert.deepEqual(Object.keys(NAMES.chapters), QUESTS.map(q => q.key));
  assert.equal(Object.keys(NAMES.chapters).length, 10);
  assert.equal(Object.values(NAMES.chapters).reduce((n, l) => n + l.length, 0), 139);
});

test('tier ranges and labels match the four tiered quests', () => {
  assert.deepEqual(run(), []);
  assert.deepEqual(Object.keys(NAMES.tiers), ['script-quest-v1', 'typescript-quest-v1', 'shell-quest-v1', 'harbor-quest-v1']);
});

test('shell first two tiers span chapters 1 to 11', () => {
  const [a, b] = NAMES.tiers['shell-quest-v1'];
  assert.deepEqual([a.id, b.id], ['beginner', 'intermediate']);
  assert.equal(a.first, 1);
  assert.equal(b.first, a.last + 1);
  assert.equal(b.last, 11);
});

test('tiers hold only the four tiered quests, not Agent', () => {
  assert.equal('agent-quest-v1' in NAMES.tiers, false);
  assert.equal(Object.keys(NAMES.tiers).length, 4);
});

test('drift reports a renamed chapter', () => {
  const real = plain(REAL);
  real.chapters['rust-quest-v1'][3].name = 'Owning things';
  const p = run(NAMES, real);
  assert.equal(p.length, 1);
  assert.match(p[0], /rust-quest-v1 chapter 4: name expected "Owning things", got "Ownership"/);
});

test('drift reports an added chapter', () => {
  const real = plain(REAL);
  real.chapters['net-quest-v1'].push({ name: 'Firewalls' });
  const p = run(NAMES, real);
  assert.ok(p.some(s => /net-quest-v1: chapter count expected 8 .* got 7 names/.test(s)), p.join('\n'));
  assert.ok(p.some(s => /net-quest-v1 chapter 8: name expected "Firewalls", got undefined/.test(s)), p.join('\n'));
});

test('drift reports a retiered chapter', () => {
  const real = plain(REAL);
  real.chapters['shell-quest-v1'][10].tier = 'advanced';
  const p = run(NAMES, real);
  assert.ok(p.some(s => /shell-quest-v1 tier intermediate: range expected 8-10, got 8-11/.test(s)), p.join('\n'));
  assert.ok(p.some(s => /shell-quest-v1 tier advanced: range expected 11-15, got 12-15/.test(s)), p.join('\n'));
  const gap = plain(REAL);
  gap.chapters['shell-quest-v1'][2].tier = 'expert';
  assert.ok(run(NAMES, gap).some(s => /shell-quest-v1 tier expert: chapters 3,16,17,18,19 are not one contiguous run/.test(s)));
});

test('drift reports a chapter that no tier range covers', () => {
  const real = plain(REAL);
  real.chapters['script-quest-v1'][22].tier = 'bogus';
  const names = plain(NAMES);
  names.tiers['script-quest-v1'][1].last = 22;
  const p = run(names, real);
  assert.equal(p.length, 1);
  assert.match(p[0], /script-quest-v1 chapter 23: covered by 0 tier ranges, expected 1/);
});

test('drift reports a blank name', () => {
  const names = plain(NAMES);
  names.chapters['ds-quest-v1'][1] = '';
  const p = run(names);
  assert.equal(p.length, 1);
  assert.match(p[0], /ds-quest-v1 chapter 2: name expected "Stacks", got ""/);
});

test('drift reports a changed tier label', () => {
  const real = plain(REAL);
  real.tiers['typescript-quest-v1'][3].name = 'Node';
  const p = run(NAMES, real);
  assert.equal(p.length, 1);
  assert.match(p[0], /typescript-quest-v1: tier ids and labels expected .*node:Node, got .*node:TypeScript with Node/);
});

test('drift reports a missing quest', () => {
  const names = plain(NAMES);
  delete names.chapters['ds-quest-v1'];
  const p = run(names);
  assert.equal(p.length, 1);
  assert.match(p[0], /^chapters keys: expected .*ds-quest-v1/);
});

test('drift reports a tiers entry for a quest that has none', () => {
  const names = plain(NAMES);
  names.tiers['agent-quest-v1'] = [{ id: 'core', label: 'Core', first: 1, last: 7 }];
  const p = run(names);
  assert.equal(p.length, 1);
  assert.match(p[0], /^tiers keys: expected .*, got .*agent-quest-v1/);
});

test('no quest page, landing page, nav or catalog references catalog-names', () => {
  const files = ['index.html', 'programming/index.html', 'math/index.html', 'trophy-room/index.html', 'shared/nav.js', 'shared/catalog.js'];
  for (const dir of ['programming', 'math']) {
    for (const d of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      if (d.isDirectory() && fs.existsSync(path.join(ROOT, dir, d.name, 'index.html'))) files.push(`${dir}/${d.name}/index.html`);
    }
  }
  assert.equal(files.length, 6 + sandbox.Catalog.QUESTS.length, 'scan should cover every quest page');
  for (const f of files) {
    const src = read(f);
    assert.ok(!src.includes('catalog-names') && !src.includes('CatalogNames'), `${f} references the names file`);
  }
});
