// Read-only measurement of chapter names and tier fields across the ten programming quests.
// Named .mjs, not .test.mjs, so no test glob runs it. Run: node tests/courses/measure-names.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHAPTERS } from '../trophy/chapters.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const sb = {};
vm.createContext(sb);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'shared/catalog.js'), 'utf8'), sb, { filename: 'shared/catalog.js' });
const quests = sb.Catalog.QUESTS.filter(q => q.subject === 'programming');

const fail = msg => { console.log(`FAIL: ${msg}`); process.exit(1); };
if (quests.length !== 10) fail(`expected 10 programming quests in the catalog, found ${quests.length}`);
for (const q of quests) if (typeof CHAPTERS[q.key] !== 'function') fail(`${q.key} has no loader in tests/trophy/chapters.mjs`);

const usable = v => typeof v === 'string' && v.trim() !== '';
const cell = s => String(s).replace(/\|/g, '\\|');
const unnamed = [];
const summaries = [];
let total = 0;

console.log('# Chapter names\n');
for (const q of quests) {
  let ch;
  try { ch = CHAPTERS[q.key](); } catch (e) { fail(`${q.key} did not load: ${e.message}`); }
  if (!Array.isArray(ch)) fail(`${q.key} loader did not return an array`);
  if (ch.length !== q.missions.length) fail(`${q.key} has ${ch.length} chapters, catalog says ${q.missions.length}`);
  total += ch.length;

  const field = ['name', 'title', 'label'].find(f => ch.some(c => usable(c[f]))) || '(none)';
  const rows = ch.map((c, i) => ({ n: i + 1, name: usable(c[field]) ? c[field] : null, tier: usable(c.tier) ? c.tier : null }));
  for (const r of rows) if (r.name === null) unnamed.push(`${q.key} chapter ${r.n}`);

  console.log(`## ${q.key} (${q.name}): ${ch.length} chapters, name field: ${field}\n`);
  console.log('| quest | chapter | name | tier |\n|---|---|---|---|');
  for (const r of rows) console.log(`| ${q.key} | ${r.n} | ${r.name === null ? '(unnamed)' : cell(r.name)} | ${r.tier ?? '-'} |`);

  const tiers = [];
  rows.forEach(r => {
    if (!r.tier) return;
    let t = tiers.find(x => x.id === r.tier);
    if (!t) tiers.push(t = { id: r.tier, ns: [] });
    t.ns.push(r.n);
  });
  tiers.forEach(t => { t.first = t.ns[0]; t.last = t.ns[t.ns.length - 1]; t.contiguous = t.ns.length === t.last - t.first + 1; });
  const tagged = rows.filter(r => r.tier).length;
  console.log(`\nTier field: ${tagged ? `${tagged} of ${ch.length} chapters carry a tier` : 'no tier field'}`);
  if (tiers.length) {
    console.log('\n| tier | first chapter | last chapter | chapters | contiguous |\n|---|---|---|---|---|');
    for (const t of tiers) console.log(`| ${t.id} | ${t.first} | ${t.last} | ${t.ns.length} | ${t.contiguous} |`);
  }
  console.log('');
  summaries.push({ q, tiers, ch });
}

console.log(`# Totals\n\nchapters: ${total} (catalog total ${quests.reduce((n, q) => n + q.missions.length, 0)})`);
if (total !== 139) fail(`total is ${total}, expected 139`);

console.log('\n# Unnamed chapters\n');
console.log(unnamed.length ? unnamed.map(u => `- ${u}`).join('\n') : 'none');

console.log('\n# Shell tiers\n');
const declared = [...fs.readFileSync(path.join(ROOT, 'programming/shell-quest/content/tiers.js'), 'utf8').matchAll(/\{id:'(\w+)',name:'([^']+)'/g)].map(m => [m[1], m[2]]);
console.log(`SHELL_DECLARED_TIERS: ${declared.map(([id, name]) => `${id}=${name}`).join(', ')}`);
const shell = summaries.find(s => s.q.key === 'shell-quest-v1');
if (!shell) fail('shell-quest-v1 is not in the catalog programming quests');
const seen = shell.tiers.map(t => t.id);
console.log(`SHELL_APPEARANCE_ORDER: ${seen.join(', ')}`);
console.log(`SHELL_ORDER_MATCHES_DECLARED: ${declared.map(d => d[0]).join() === seen.join()}`);
const two = shell.tiers.slice(0, 2);
const ns = two.flatMap(t => t.ns);
const lo = Math.min(...ns), hi = Math.max(...ns);
console.log(`SHELL_FIRST_TWO_TIERS: ${two.map(t => t.id).join('+')} chapters ${lo}-${hi}, contiguous ${ns.length === hi - lo + 1 && two.every(t => t.contiguous)}, equals 1-11: ${lo === 1 && hi === 11 && ns.length === 11}`);
