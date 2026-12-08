// Python rounds exact decimal ties to the even digit; JS toFixed rounds them up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadContent } from '../content-loader.mjs';

const { PY } = loadContent('python-quest', { parts: [[null, 'const ERRS={']], returns: ['PY'] });

// [source, CPython output]; the inf and nan rows pin today's text, which differs from CPython's.
const rows = [
  ['print(round(0.125, 2))', '0.12'],
  ['print(f"{1.25:.1f}")', '1.2'],
  ['print(f"{2.5:.0f}")', '2'],
  ['print(round(25, -1))', '20'],
  ['print(round(2.675, 2))', '2.67'],
  ['print(round(0.35, 1))', '0.3'],
  ['print(round(35, -1))', '40'],
  ['print(round(15, -1))', '20'],
  ['print(round(-25, -1))', '-20'],
  ['print(round(-35, -1))', '-40'],
  ['print(round(25.0, -1))', '20.0'],
  ['print(round(24.0, -1))', '20.0'],
  ['print(round(26.0, -1))', '30.0'],
  ['print(round(-0.125, 2))', '-0.12'],
  ['print(round(0.375, 2))', '0.38'],
  ['print(round(2.5, 0))', '2.0'],
  ['print(round(3.5, 0))', '4.0'],
  ['print(round(-0.4, 0))', '-0.0'],
  ['print(round(-0.5, 0))', '-0.0'],
  ['print(round(-25.0, -1))', '-20.0'],
  ['print(round(-5.0, -1))', '-0.0'],
  ['print(round(-4.0, -1))', '-0.0'],
  ['print(f"{0.5:.0f}")', '0'],
  ['print(f"{1.5:.0f}")', '2'],
  ['print(f"{-2.5:.0f}")', '-2'],
  ['print(f"{-0.5:.0f}")', '-0'],
  ['print("{:.2f}".format(0.125))', '0.12'],
  ['print(f"{0.125:.2}")', '0.12'],
  ['print(f"{2.5:>6.0f}")', '     2'],
  ['print(f"{0.125:.0%}")', '12%'],
  ['print(f"{0.375:.0%}")', '38%'],
  ['print(f"{1.005:.2f}")', '1.00'],
  ['print(f"{3:.1f}")', '3.0'],
  ['print(f"{72.456:.1f}")', '72.5'],
  ['print(round(7))', '7'],
  ['print(round(3, 2))', '3'],
  ['print(f"{1.5:.100f}")', '1.5' + '0'.repeat(99)],
  ['print(round(1.5, 100))', '1.5'],
  ['print(f"{float(\'inf\'):.2f}")', 'Infinity'],
  ['print(f"{float(\'-inf\'):.2f}")', '-Infinity'],
  ['print(f"{float(\'nan\'):.0%}")', 'NaN%'],
  ['print(round(float(\'inf\'), 2))', 'inf'],
  ['print(round(float(\'nan\'), 1))', 'nan'],
];

for (const [src, want] of rows) {
  test(src, () => {
    const res = PY.run(src);
    assert.equal(res.error, null);
    assert.equal(res.out, want + '\n');
  });
}
