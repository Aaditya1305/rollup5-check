'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { changes, direction, append } = require('../index/events');
const { build, html, rss, anchor, esc } = require('../index/site');

const P = (name, status, extra = {}) => ({ name, version: '1.0.0', status, peerRollup: '^4', peerAdmits5: false, weeklyDownloads: 10, counts: {}, rules: {}, findings: [], ...extra });

test('changes: first run (no old index) records nothing', () => {
  assert.deepEqual(changes(null, { plugins: [P('a', 'ready')] }), []);
  assert.deepEqual(changes({ plugins: [] }, { plugins: [P('a', 'ready')] }), []);
});

test('changes: status change, new plugin and peer widening', () => {
  const old = { plugins: [P('a', 'peer-only'), P('b', 'ready'), P('c', 'check', { peerRollup: '^4' })] };
  const neu = {
    generated: '2026-12-14T05:00:00Z',
    plugins: [P('a', 'ready', { version: '2.0.0', peerAdmits5: true }), P('b', 'ready'), P('c', 'check', { peerRollup: '^4 || ^5', peerAdmits5: true }), P('d', 'no-peer')],
  };
  const ev = changes(old, neu);
  assert.deepEqual(ev.map((e) => [e.name, e.kind, e.from, e.to]), [['a', 'status', 'peer-only', 'ready'], ['c', 'peer', 'check', 'check'], ['d', 'added', null, 'no-peer']]);
  assert.equal(ev[0].date, '2026-12-14T05:00:00Z');
  assert.equal(ev[0].prevVersion, '1.0.0');
});

test('direction: closer to ready is better', () => {
  assert.equal(direction('peer-only', 'ready'), 'better');
  assert.equal(direction('ready', 'breaks'), 'worse');
  assert.equal(direction(null, 'ready'), 'added');
});

test('append keeps the newest first and caps the list', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ev-')), 'e.json');
  append(f, [{ n: 1 }]);
  const all = append(f, [{ n: 2 }, { n: 3 }], 2);
  assert.deepEqual(all, [{ n: 2 }, { n: 3 }]);
});

test('anchor and escaping', () => {
  assert.equal(anchor('@rollup/plugin-json'), 'rollup-plugin-json');
  assert.equal(anchor('rollup-plugin-dts'), 'rollup-plugin-dts');
  assert.equal(esc('<a href="x">&'), '&lt;a href=&quot;x&quot;&gt;&amp;');
});

test('html: rows sorted by downloads, anchors, filters and escaped names', () => {
  const idx = { generated: '2026-12-10T21:12:08Z', byStatus: { ready: 1, check: 1 }, plugins: [
    P('small<x>', 'ready', { weeklyDownloads: 1, peerAdmits5: true }),
    P('@rollup/plugin-big', 'check', { weeklyDownloads: 1000, findings: [{ file: 'dist/i.js', line: 3, rule: 'return-ast', severity: 'warning' }], rules: { 'return-ast': 1, 'id-suffix-match': 2 } }),
  ] };
  const h = html(idx, []);
  assert.ok(h.indexOf('id="rollup-plugin-big"') < h.indexOf('id="small-x-"'));
  assert.ok(h.includes('small&lt;x&gt;'));
  assert.ok(!h.includes('small<x>'));
  assert.ok(h.includes('data-f="peer-only"'));
  assert.ok(h.includes('<code>dist/i.js:3</code>'));
  assert.match(h, /silent: <a href="https:\/\/github.com\/rollup\/rollup\/pull\/\d+">id-suffix-match<\/a> ×2/);
  assert.ok(!h.includes('Recent changes'));
});

test('rss: one item per event, link to the anchor, valid dates', () => {
  const x = rss([{ date: '2026-12-14T05:00:00Z', name: '@rollup/plugin-a', from: 'peer-only', to: 'ready', version: '2.0.0', prevVersion: '1.0.0', kind: 'status' }], { generated: '2026-12-14T05:00:00Z' });
  assert.equal((x.match(/<item>/g) || []).length, 1);
  assert.ok(x.includes('#rollup-plugin-a</link>'));
  assert.ok(x.includes('Peer range only → Ready (1.0.0 → 2.0.0)'));
  assert.ok(x.includes('Mon, 14 Dec 2026 05:00:00 GMT'));
});

test('build writes the site from the real data', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'));
  const r = build(path.join(__dirname, '..', 'data'), out);
  assert.ok(r.plugins >= 50);
  for (const f of ['index.html', 'feed.xml', 'index.json', 'events.json', '.nojekyll']) assert.ok(fs.existsSync(path.join(out, f)), f);
  const h = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
  assert.equal((h.match(/<tr id=/g) || []).length, r.plugins);
});
