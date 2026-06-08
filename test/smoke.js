// Standalone smoke test for the diff engine — runs against the built bundle.
// Usage: node test/smoke.js
const fs = require('fs');
const path = require('path');

// Use esbuild to build a node-friendly bundle of just the engine for the test.
const esbuild = require('esbuild');
const tmpOut = path.join(__dirname, '_engine.cjs');

esbuild.buildSync({
  entryPoints: [path.join(__dirname, '..', 'src', 'diff', 'engine.ts')],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'node20',
  outfile: tmpOut,
  logLevel: 'silent',
});

const { computeRichDiff } = require(tmpOut);

const before = fs.readFileSync(path.join(__dirname, 'fixtures', 'before.md'), 'utf8');
const after = fs.readFileSync(path.join(__dirname, 'fixtures', 'after.md'), 'utf8');

let failed = 0;
function check(name, condition, detail) {
  if (condition) {
    console.log(`  ok  ${name}`);
  } else {
    console.log(`  FAIL ${name}${detail ? ' — ' + detail : ''}`);
    failed++;
  }
}

console.log('side-by-side / inline:');
const a = computeRichDiff(before, after, { viewMode: 'side-by-side', granularity: 'inline' });
check('html non-empty', a.html.length > 0);
check('has side-by-side wrapper', a.html.includes('md-rd-side-by-side'));
check('detects added blocks', a.stats.added >= 1, `added=${a.stats.added}`);
check('detects modified blocks', a.stats.modified >= 1, `modified=${a.stats.modified}`);
check('has unchanged blocks', a.stats.unchanged >= 1, `unchanged=${a.stats.unchanged}`);

console.log('inline / inline:');
const b = computeRichDiff(before, after, { viewMode: 'inline', granularity: 'inline' });
check('has inline wrapper', b.html.includes('md-rd-inline'));
check('has word-level ins span', b.html.includes('<ins class="md-rd-word">'), 'no <ins class="md-rd-word">');

console.log('block-only granularity:');
const c = computeRichDiff(before, after, { viewMode: 'inline', granularity: 'block' });
check('no word-level spans', !c.html.includes('md-rd-word'));

console.log('empty inputs:');
const d = computeRichDiff('', '# Hello', { viewMode: 'inline', granularity: 'inline' });
check('empty left -> all added', d.stats.added >= 1 && d.stats.removed === 0);

console.log('identical inputs:');
const e = computeRichDiff(before, before, { viewMode: 'inline', granularity: 'inline' });
check('identical -> all unchanged', e.stats.added === 0 && e.stats.removed === 0 && e.stats.modified === 0);

fs.unlinkSync(tmpOut);

if (failed > 0) {
  console.log(`\n${failed} test(s) failed`);
  process.exit(1);
} else {
  console.log('\nall smoke tests passed');
}
