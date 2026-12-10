'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { isCandidate, topByDownloads, status, summarise, repoUrl, section5, headings } = require('../index/lib');
const { snapshot, diff, report } = require('../index/changelog');

test('isCandidate: keyword or @rollup scope, but not rollup itself or its native binaries', () => {
  assert.equal(isCandidate({ name: 'rollup-plugin-x', keywords: ['rollup-plugin'] }), true);
  assert.equal(isCandidate({ name: '@rollup/plugin-json', keywords: [] }), true);
  assert.equal(isCandidate({ name: '@rollup/rollup-linux-x64-gnu' }), false);
  assert.equal(isCandidate({ name: '@rollup/wasm-node' }), false);
  assert.equal(isCandidate({ name: 'rollup', keywords: ['rollup-plugin'] }), false);
  assert.equal(isCandidate({ name: 'left-pad', keywords: ['rollup'] }), false);
});

test('topByDownloads sorts by downloads, then name', () => {
  const r = topByDownloads([{ name: 'b' }, { name: 'a' }, { name: 'c' }], { a: 5, b: 5, c: 9 }, 2);
  assert.deepEqual(r.map((x) => x.name), ['c', 'a']);
});

test('status levels', () => {
  assert.equal(status({ counts: { error: 1 } }), 'breaks');
  assert.equal(status({ counts: { warning: 2 }, peerAdmits5: true }), 'check');
  assert.equal(status({ counts: { silent: 4 }, peerAdmits5: true }), 'ready');
  assert.equal(status({ counts: {}, peerAdmits5: false, peerBlocks: true }), 'peer-only');
  assert.equal(status({ counts: {}, peerAdmits5: null, peerBlocks: false }), 'no-peer');
});

test('summarise counts findings, keeps silent ones out of the list and reads the peer range', () => {
  const f = [
    { file: 'a.js', line: 1, rule: 'return-ast', severity: 'warning' },
    { file: 'a.js', line: 2, rule: 'x', severity: 'silent' },
  ];
  const e = summarise('p', '1.0.0', { peerDependencies: { rollup: '^3 || ^4' }, repository: { url: 'git+https://github.com/o/p.git' } }, f, 3);
  assert.deepEqual(e.counts, { error: 0, warning: 1, silent: 1 });
  assert.equal(e.findings.length, 1);
  assert.equal(e.peerBlocks, true);
  assert.equal(e.repository, 'https://github.com/o/p');
  assert.equal(e.status, 'check');
  assert.equal(summarise('q', '1.0.0', { peerDependencies: { rollup: '>=3' } }, [], 1).status, 'ready');
});

test('repoUrl normalises npm repository fields', () => {
  assert.equal(repoUrl('github:o/p'), 'https://github.com/o/p');
  assert.equal(repoUrl('o/p'), 'https://github.com/o/p');
  assert.equal(repoUrl({ url: 'git://github.com/o/p.git' }), 'https://github.com/o/p');
  assert.equal(repoUrl({ url: 'ssh://git@github.com/o/p.git' }), 'https://github.com/o/p');
  assert.equal(repoUrl(null), null);
});

const CL = '# rollup changelog\n\n## 5.0.0\n\n_2026-12-01_\n\n### BREAKING CHANGES\n\n##### Caching\n\n- text\n\n## 4.53.0\n\n### Features\n\n- old\n';

test('section5 cuts the 5.0.0 entry only', () => {
  const s = section5(CL);
  assert.ok(s.startsWith('## 5.0.0'));
  assert.ok(!s.includes('4.53.0'));
  assert.deepEqual(headings(s), ['BREAKING CHANGES', 'Caching']);
  assert.equal(section5('## 4.0.0\n'), '');
});

test('changelog diff: 4.x entries do not trigger, new 5.0.0 headings do', () => {
  const a = snapshot(CL);
  assert.equal(diff(a, snapshot(CL + '\n## 4.52.0\n- older\n')).changed, false);
  const b = snapshot(CL.replace('##### Caching', '##### Caching\n\n- more\n\n##### Sourcemaps'));
  const d = diff(a, b);
  assert.equal(d.changed, true);
  assert.deepEqual(d.added, ['Sourcemaps']);
  assert.match(report(d), /New headings:\n- Sourcemaps/);
});
