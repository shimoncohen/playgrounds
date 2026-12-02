// Checks the engine against a real PostGIS: loads PQ.WORLD into a throwaway server and runs every mission answer, every wrong
// query, every field-guide example, every one-literal query in engine.test.mjs and the PROBES below there and in the engine, then compares what psql prints with what the engine prints.
// Exits 1 on any mismatch; writes nothing.
//   sh tests/postgis/docker-run.sh --version && node tests/postgis/verify-postgis.mjs
// POSTGIS_IMAGE (in docker-run.sh): the image, pinned by @sha256 digest. PQ_JOBS: queries run at once (default 4).
// What counts as the same:
// - rows in order when the query ends in ORDER BY, otherwise as a multiset;
// - a geometry (hex EWKB) by type, SRID and coordinates within 1e-9; the same vertices in another order is reported apart;
// - a number by its text; the same value printed differently (0.002 vs 0.0020) is a mismatch, and a float that differs
//   only past its ninth significant digit (relative 1e-9) is counted as float noise, not a mismatch, and so are numbers
//   inside text (WKT, GeoJSON) that differ only that much;
// - a cluster id column by the groups it makes, never by its numbers (PostGIS may number the same groups differently);
// - an error by its first line (ERROR:  ...); the LINE and caret are not compared;
// - a query the engine refuses on purpose ("this practice database ...": UNION, geography, the join and buffer caps) is
//   listed as a limit and does not fail the run, whatever PostGIS does with it.
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from './harness.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const RUNNER = ['sh', path.join(ROOT, 'tests/postgis/docker-run.sh')];
const JOBS = Math.max(1, Number(process.env.PQ_JOBS) || 4);
const NONCE = 'verify' + process.pid;
const PQ = load();
const G = PQ.geo;

const run = (args, input) => new Promise((resolve, reject) => {
  const p = execFile(RUNNER[0], [...RUNNER.slice(1), ...args], { cwd: ROOT, timeout: 120000, maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
    if (err && err.killed) reject(new Error('runner timed out'));
    else if (err && typeof err.code !== 'number') reject(err);
    else resolve({ stdout, stderr, code: err ? err.code : 0 });
  });
  p.stdin.end(input || '');
});

/* ---------- the world as SQL ---------- */
const lit = v => v === null ? 'NULL' : typeof v === 'number' ? String(v) : G.isGeom(v) ? `ST_GeomFromEWKT('${G.ewkt(v)}')` : `'${String(v).replace(/'/g, "''")}'`;
function worldSql() {
  const out = [];
  for (const [name, t] of Object.entries(PQ.WORLD)) {
    const cols = t.cols.map(c => `${c.name} ${c.type}${t.pk === c.name ? ' PRIMARY KEY' : ''}`);
    out.push(`CREATE TABLE ${name} (${cols.join(', ')});`);
    out.push(`INSERT INTO ${name} VALUES ${t.rows.map(r => '(' + r.map(lit).join(', ') + ')').join(',\n  ')};`);
  }
  return out.join('\n');
}

/* ---------- the queries ---------- */
// edge cases the course does not reach: literal types, numeric scale, join scope, the sphere radius, odd input
const PROBES = [
  "SELECT 1 IS DISTINCT FROM '1';", "SELECT 1 IS NOT DISTINCT FROM '1';", "SELECT NULL IS DISTINCT FROM NULL;",
  'SELECT 7.0 / 2;', 'SELECT 1.50 + 1;', 'SELECT 2.5::numeric;', 'SELECT round(2.5);', 'SELECT round(1.2345, 2);', 'SELECT 10 / 4;', 'SELECT 10 % 4;',
  'SELECT w.name FROM wells w JOIN zones z ON z.id = p.id JOIN places p ON p.id = w.id;',
  'SELECT ST_DistanceSphere(ST_SetSRID(ST_MakePoint(0, 0), 4326), ST_SetSRID(ST_MakePoint(1, 0), 4326));',
  'SELECT ST_NPoints(ST_Buffer(ST_MakePoint(0, 0), 1));', 'SELECT ST_NPoints(ST_Buffer(ST_MakePoint(0, 0), 1, 2));',
  'SELECT ST_AsText(ST_Centroid(geom)) FROM zones;', 'SELECT ST_AsText(ST_ConvexHull(ST_Collect(geom))) FROM stones;',
  'SELECT ST_AsGeoJSON(geom) FROM places WHERE id = 1;', 'SELECT ST_Extent(geom) FROM wells;', 'SELECT ST_Envelope(geom) FROM trails;',
  'SELECT count(*), count(name), min(depth_m), max(depth_m), sum(depth_m), avg(depth_m) FROM wells;',
  "SELECT name FROM places WHERE name LIKE 'M%' ORDER BY name;", 'SELECT DISTINCT kind FROM places ORDER BY kind;',
  'SELECT name FROM wells ORDER BY depth_m DESC LIMIT 2 OFFSET 1;', 'SELECT kind, count(*) FROM places GROUP BY kind HAVING count(*) > 1 ORDER BY kind;',
  'SELECT ST_SRID(ST_MakePoint(1, 2));', 'SELECT ST_Distance(geom, ST_MakePoint(-40, 35)) FROM places WHERE id = 1;',
  "SELECT 'a' || 1;", 'SELECT NULL::integer + 1;', 'SELECT 1 / 0;', 'SELECT nme FROM places;', 'SELECT name FROM wells w, zones z;',
];

function queries() {
  const seen = new Map();
  const add = (sql, from) => { if (typeof sql === 'string' && sql.trim() && !seen.has(sql)) seen.set(sql, from); };
  PQ.CH.forEach((ch, ci) => ch.missions.forEach((m, mi) => {
    const k = `${ci + 1}.${mi + 1}`;
    add(m.answer, `${k} answer`);
    (m.wrong || []).forEach((w, i) => add(w, `${k} wrong ${i + 1}`));
  }));
  PQ.GUIDE.forEach(g => g.ex.forEach(([sql], i) => add(sql, `guide "${g.c}" ${i + 1}`)));
  // q('...') and err("...") calls with one plain literal; their expected values came from the engine, so check them here too
  const tests = fs.readFileSync(path.join(ROOT, 'tests/postgis/engine.test.mjs'), 'utf8');
  for (const m of tests.matchAll(/\b(?:q|err)\((?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")\)/g)) add((m[1] ?? m[2]).replace(/\\(.)/g, '$1'), 'engine.test.mjs');
  PROBES.forEach(sql => add(sql, 'probe'));
  return [...seen].map(([sql, from]) => ({ sql, from }));
}

/* ---------- reading hex EWKB ---------- */
function ewkb(hex) {
  if (!/^0[01][0-9A-F]{8,}$/i.test(hex) || hex.length % 2) return null;
  const b = Buffer.from(hex, 'hex');
  let o = 0;
  const geom = () => {
    const le = b[o] === 1; o += 1;
    const u32 = () => { const v = le ? b.readUInt32LE(o) : b.readUInt32BE(o); o += 4; return v; };
    const f64 = () => { const v = le ? b.readDoubleLE(o) : b.readDoubleBE(o); o += 8; return v; };
    const t = u32(), srid = t & 0x20000000 ? u32() : 0, type = t & 0xff;
    const pt = () => [f64(), f64()], pts = () => Array.from({ length: u32() }, pt);
    let c;
    if (type === 1) c = pt();
    else if (type === 2) c = pts();
    else if (type === 3) c = Array.from({ length: u32() }, pts);
    else if (type >= 4 && type <= 7) c = Array.from({ length: u32() }, geom);
    else throw new Error('geometry type ' + type);
    return { type, srid, c };
  };
  try { const g = geom(); return o === b.length ? g : null; } catch { return null; }
}
const flat = c => typeof c === 'number' ? [c] : Array.isArray(c) ? c.flatMap(flat) : flat(c.c);
const verts = g => { const f = flat(g), v = []; for (let i = 0; i < f.length; i += 2) v.push(f[i].toFixed(9) + ' ' + f[i + 1].toFixed(9)); return v.sort(); };
const shapeOf = g => JSON.stringify(g, (k, v) => typeof v === 'number' && k !== 'type' && k !== 'srid' ? 0 : v);

/* ---------- comparing ---------- */
const NUM = /^-?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i, NUMS = /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;
const near = (x, y) => Math.abs(x - y) <= 1e-9 * Math.max(Math.abs(x), Math.abs(y));
// how two printed values compare: 'same', 'noise' (tolerated), or the kind of mismatch
function cell(a, b) {
  if (a === b) return 'same';
  const ga = ewkb(a), gb = ewkb(b);
  if (ga && gb) {
    if (ga.type !== gb.type || ga.srid !== gb.srid) return 'geometry';
    const fa = flat(ga), fb = flat(gb);
    if (shapeOf(ga) === shapeOf(gb) && fa.every((x, i) => Math.abs(x - fb[i]) <= 1e-9)) return 'noise';
    return verts(ga).join() === verts(gb).join() ? 'vertex order' : 'geometry';
  }
  if (NUM.test(a) && NUM.test(b)) {
    const x = Number(a), y = Number(b);
    if (x === y) return 'number format';
    return near(x, y) ? 'noise' : 'number';
  }
  const na = a.match(NUMS) || [], nb = b.match(NUMS) || [];
  if (a.replace(NUMS, '#') === b.replace(NUMS, '#') && na.length === nb.length && na.every((x, i) => near(Number(x), Number(nb[i])))) return 'noise';
  return 'text';
}
// a row's sort key, rounded so float noise does not change the order
const keyOf = cols => cols.map(v => { const g = ewkb(v); if (g) return verts(g).join(); return NUM.test(v) ? (+Number(v).toPrecision(9)).toString() : v; }).join('\u0001');
const rowsOf = text => text === '' ? [] : text.replace(/\n$/, '').split('\n').map(l => l.split('|'));
// psql ends every row with a newline, so a row holding one NULL still shows as a line
// sort rows by their non-cluster columns, then number each cluster column's values in order of first appearance
function canon(rows, clusterCols) {
  const plain = r => r.filter((_, j) => !clusterCols.includes(j));
  rows = [...rows].sort((a, b) => keyOf(plain(a)) < keyOf(plain(b)) ? -1 : keyOf(plain(a)) > keyOf(plain(b)) ? 1 : 0);
  for (const j of clusterCols) {
    const lab = new Map();
    rows = rows.map(r => { const v = r[j]; if (v === '') return r; if (!lab.has(v)) lab.set(v, 'c' + lab.size); const c = [...r]; c[j] = lab.get(v); return c; });
  }
  return rows;
}

function engine(sql) {
  const r = PQ.run(PQ.freshDb(), sql);
  if (!r.ok) return { error: 'ERROR:  ' + r.error.message, unsupported: /^this practice database/.test(r.error.message) };
  const text = r.results.map(res => res.rows.map(row => row.map((v, i) => PQ.show(v, res.cols[i].type)).join('|') + '\n').join('')).join('');
  const last = r.results.at(-1);
  const clusterCols = last ? last.cols.map((c, j) => c.cluster ? j : -1).filter(j => j >= 0) : [];
  return { text, ordered: !!(last && last.ast && last.ast.order && last.ast.order.length), clusterCols };
}

function compare(q, eng, real) {
  const realError = real.code !== 0 ? (real.stderr.split('\n').find(l => /ERROR:/.test(l)) || real.stderr.trim()).replace(/^psql:[^:]*:\d+: /, '') : null;
  if (eng.unsupported) return { kind: 'limit', engine: eng.error, postgis: realError || real.stdout };
  if (eng.error || realError) {
    if (eng.error === realError) return null;
    const kind = !realError ? 'engine errors, PostGIS runs it' : !eng.error ? 'PostGIS errors, engine runs it' : 'different error';
    return { kind, engine: eng.error || eng.text, postgis: realError || real.stdout };
  }
  let a = rowsOf(eng.text), b = rowsOf(real.stdout);
  if (a.length !== b.length || a.some((r, i) => r.length !== b[i].length)) return { kind: 'row count or shape', engine: eng.text, postgis: real.stdout };
  if (eng.clusterCols.length) { a = canon(a, eng.clusterCols); b = canon(b, eng.clusterCols); }
  else if (!eng.ordered) { a = [...a].sort((x, y) => keyOf(x) < keyOf(y) ? -1 : keyOf(x) > keyOf(y) ? 1 : 0); b = [...b].sort((x, y) => keyOf(x) < keyOf(y) ? -1 : keyOf(x) > keyOf(y) ? 1 : 0); }
  const kinds = new Set();
  a.forEach((r, i) => r.forEach((v, j) => kinds.add(cell(v, b[i][j]))));
  kinds.delete('same');
  if (kinds.has('noise')) { kinds.delete('noise'); q.noise = true; }
  if (!kinds.size) return null;
  return { kind: [...kinds].join(', '), engine: eng.text, postgis: real.stdout };
}

const t0 = Date.now();
const list = queries();
const started = await run(['start', NONCE]);
if (started.code !== 0) { console.error(started.stderr || started.stdout); process.exit(2); }
let failed = [];
try {
  const w = await run(['load', NONCE], worldSql());
  if (w.code !== 0) throw new Error('loading the world failed: ' + w.stderr);
  let next = 0;
  const worker = async () => {
    while (next < list.length) {
      const q = list[next++];
      const real = await run(['psql', NONCE], q.sql);
      const bad = compare(q, engine(q.sql), real);
      if (bad) failed.push({ ...q, ...bad });
    }
  };
  await Promise.all(Array.from({ length: JOBS }, worker));
} finally {
  await run(['stop', NONCE]);
}

const short = s => { s = String(s).trim(); const l = s.split('\n').map(x => x.length > 160 ? x.slice(0, 160) + '...' : x); return (l.length > 6 ? [...l.slice(0, 6), `... (${l.length} lines)`] : l).join('\n      '); };
const limits = failed.filter(f => f.kind === 'limit');
failed = failed.filter(f => f.kind !== 'limit').sort((x, y) => x.kind < y.kind ? -1 : x.kind > y.kind ? 1 : 0);
if (limits.length) console.log(`limits (the engine refuses these on purpose):\n${limits.map(f => `  ${short(f.sql)}\n    engine: ${short(f.engine)}`).join('\n')}`);
for (const f of failed) console.log(`\n[${f.kind}] ${f.from}\n  ${short(f.sql)}\n  engine:  ${short(f.engine)}\n  postgis: ${short(f.postgis)}`);
const byKind = {};
for (const f of failed) byKind[f.kind] = (byKind[f.kind] || 0) + 1;
console.log(`\n${list.length} queries, ${failed.length} mismatches${failed.length ? ' ' + JSON.stringify(byKind) : ''}, ${limits.length} limits, ${list.filter(q => q.noise).length} with float noise only, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
process.exit(failed.length ? 1 : 0);
