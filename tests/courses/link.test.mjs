import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = ['shared/catalog.js', 'shared/trophies.js', 'shared/courses.js'].map(f => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]);
const GLOBALS = { CompressionStream, DecompressionStream, Blob, Response, TextEncoder, TextDecoder, btoa, atob };

function load(globals = GLOBALS) {
  const sandbox = { ...globals };
  vm.createContext(sandbox);
  for (const [f, src] of SRC) vm.runInContext(src, sandbox, { filename: f });
  return sandbox.Courses;
}
const C = load();
const plain = x => JSON.parse(JSON.stringify(x));

const EXAMPLE = {
  format: 'playgrounds-course',
  version: 1,
  id: 'new-teammate',
  title: 'New teammate path',
  steps: [
    { quest: 'shell-quest', chapters: '1-8' },
    { quest: 'ds-quest', chapters: '1', missions: '1-4' },
    { quest: 'script-quest' },
  ],
};
const b64url = buf => Buffer.from(buf).toString('base64url');
const j = bytes => 'j.' + b64url(bytes);
const z = bytes => 'z.' + b64url(zlib.deflateRawSync(bytes));
const link = payload => 'https://example.test/courses/#course=' + payload;
const NOT_LINK = "That isn't a team course link.";
const DAMAGED = 'That link is damaged or incomplete.';
const CAP = 'That link expands to more than 64 KB, so it was not opened.';
// The errors come from the vm realm, so `instanceof Error` would fail.
const rejects = (p, message) => assert.rejects(p, e => e.message === message);

test('a course survives encode and decode in both forms', async () => {
  const course = plain(C.parseCourse(JSON.stringify(EXAMPLE)));
  const zl = await C.encodeLink(course, 'https://example.test/courses/');
  const jl = await C.encodeLink(course, 'https://example.test/courses/', { plain: true });
  assert.ok(zl.startsWith('https://example.test/courses/#course=z.'));
  assert.ok(jl.startsWith('https://example.test/courses/#course=j.'));
  assert.deepEqual(plain(await C.decodeLink(zl)), course);
  assert.deepEqual(plain(await C.decodeLink(jl)), course);
  assert.deepEqual(plain(await C.decodeLink(zl.slice(zl.indexOf('#')))), course);
  assert.deepEqual(plain(await C.decodeLink(zl.slice(zl.indexOf('course=') + 7))), course);
});

test('an independently built z. and j. payload decodes', async () => {
  const bytes = Buffer.from(JSON.stringify(EXAMPLE));
  assert.deepEqual(plain(await C.decodeLink(link(z(bytes)))), plain(C.parseCourse(JSON.stringify(EXAMPLE))));
  assert.deepEqual(plain(await C.decodeLink(link(j(bytes)))), plain(C.parseCourse(JSON.stringify(EXAMPLE))));
});

test('garbage and truncated links give a clear error', async () => {
  await rejects(C.decodeLink(link('z.' + b64url(Buffer.from('this is not deflate data at all')))), DAMAGED);
  const good = z(Buffer.from(JSON.stringify(EXAMPLE)));
  await rejects(C.decodeLink(link(good.slice(0, -8))), DAMAGED);
  await rejects(C.decodeLink('https://example.test/courses/#course='), NOT_LINK);
  await rejects(C.decodeLink('https://example.test/courses/'), NOT_LINK);
});

test('an unknown prefix is not a link', async () => {
  await rejects(C.decodeLink(link('x.' + b64url(Buffer.from('{}')))), NOT_LINK);
  await rejects(C.decodeLink(link(b64url(Buffer.from('{}')))), NOT_LINK);
});

test('invalid base64url is refused', async () => {
  for (const bad of ['j.ab+c', 'j.ab=', 'j.a b', 'j.ab/c', 'j.abcde']) await rejects(C.decodeLink(link(bad)), NOT_LINK);
});

// The 100,000 count is the whole payload, prefix included. 'z.' + 99,998 'A' characters decodes to zero bytes,
// which are not valid deflate, so it passes the length check and fails later as damaged.
test('payload length 100,000 passes the length check and 100,001 does not', async () => {
  await rejects(C.decodeLink(link('z.' + 'A'.repeat(99998))), DAMAGED);
  await rejects(C.decodeLink(link('z.' + 'A'.repeat(99999))), 'That link is too long to open (over 100,000 characters).');
  await rejects(C.decodeLink(link('j.' + 'A'.repeat(99999))), 'That link is too long to open (over 100,000 characters).');
});

test('invalid UTF-8 gives the damaged message', async () => {
  const bad = Buffer.from([0xff, 0xfe]);
  await rejects(C.decodeLink(link(j(bad))), DAMAGED);
  await rejects(C.decodeLink(link(z(bad))), DAMAGED);
});

test('valid base64url of text that is not JSON gives the damaged message', async () => {
  await rejects(C.decodeLink(link(j(Buffer.from('not json')))), DAMAGED);
  await rejects(C.decodeLink(link(z(Buffer.from('not json')))), DAMAGED);
});

test('parseCourse messages pass through', async () => {
  await rejects(C.decodeLink(link(j(Buffer.from(JSON.stringify({ ...EXAMPLE, version: 2 }))))), 'This course was made with a newer version of the playgrounds.');
  await rejects(C.decodeLink(link(j(Buffer.from(JSON.stringify({ ...EXAMPLE, format: 'other' }))))), "That doesn't look like a team course file.");
});

// 70,000 bytes encode to about 93,000 characters, under the 100,000 link limit.
test('the j. form is capped at 64 KB', async () => {
  await rejects(C.decodeLink(link(j(Buffer.alloc(70000, 'a')))), CAP);
  await rejects(C.decodeLink(link(j(Buffer.alloc(65537, 'a')))), CAP);
});

test('a z. link that would expand past 64 KB is aborted while reading', async () => {
  let pulled = 0;
  const unhandled = [];
  const onUnhandled = e => unhandled.push(e);
  process.on('unhandledRejection', onUnhandled);
  class CountingDecompressionStream {
    constructor(format) {
      const real = new DecompressionStream(format);
      const counter = new TransformStream({ transform(chunk, ctl) { pulled += chunk.length; ctl.enqueue(chunk); } });
      this.writable = real.writable;
      this.readable = real.readable.pipeThrough(counter);
    }
  }
  try {
    const payload = z(Buffer.alloc(32 * 1024 * 1024));
    assert.ok(payload.length < 100000);
    const counted = load({ ...GLOBALS, DecompressionStream: CountingDecompressionStream });
    await rejects(counted.decodeLink(link(payload)), CAP);
    await new Promise(r => setTimeout(r, 50));
    assert.ok(pulled < 2 * 1024 * 1024, 'pulled ' + pulled);
    assert.deepEqual(unhandled, []);
  } finally {
    process.off('unhandledRejection', onUnhandled);
  }
});

test('without streams a link is plain and a z. link says to use a current browser', async () => {
  const { CompressionStream: _c, DecompressionStream: _d, ...rest } = GLOBALS;
  const bare = load(rest);
  const course = plain(bare.parseCourse(JSON.stringify(EXAMPLE)));
  const out = await bare.encodeLink(course, 'https://example.test/c/');
  assert.ok(out.startsWith('https://example.test/c/#course=j.'));
  assert.deepEqual(plain(await bare.decodeLink(out)), course);
  await rejects(bare.decodeLink(link(z(Buffer.from(JSON.stringify(EXAMPLE))))), 'Open this link in a current browser, or use the course file.');
});

test('linkBase warns on file, localhost and preview paths and is plain otherwise', () => {
  const only = 'This link works only on this computer. Send the file instead.';
  const loc = (protocol, hostname, pathname, host = hostname) => plain(C.linkBase({ protocol, host, hostname, pathname }));
  assert.deepEqual(loc('file:', '', '/home/me/courses/index.html', ''), { base: 'file:///home/me/courses/index.html', warning: { kind: 'file', message: only } });
  assert.deepEqual(loc('http:', 'localhost', '/courses/', 'localhost:8000'), { base: 'http://localhost:8000/courses/', warning: { kind: 'localhost', message: only } });
  assert.equal(loc('http:', '127.0.0.1', '/courses/', '127.0.0.1:8000').warning.kind, 'localhost');
  assert.equal(loc('http:', '[::1]', '/courses/', '[::1]:8000').warning.kind, 'localhost');
  assert.deepEqual(loc('https:', 'example.test', '/playgrounds/pr-preview/pr-9/courses/'), {
    base: 'https://example.test/playgrounds/pr-preview/pr-9/courses/',
    warning: { kind: 'preview', message: 'This preview link stops working when its pull request closes. Send the file instead.' },
  });
  assert.deepEqual(loc('https:', 'example.test', '/courses/'), { base: 'https://example.test/courses/', warning: null });
  const withExtras = plain(C.linkBase({ protocol: 'https:', host: 'example.test', hostname: 'example.test', pathname: '/courses/', hash: '#course=z.abc', search: '?x=1' }));
  assert.equal(withExtras.base, 'https://example.test/courses/');
});

test('LINK_WARN is a positive integer', () => {
  assert.ok(Number.isInteger(C.LINK_WARN) && C.LINK_WARN > 0);
});
