#!/usr/bin/env node
'use strict';
// Builds data/index.json: the most-downloaded Rollup plugins, each published tarball run through the scanner.
// Tarballs are downloaded and unpacked with `tar`; no install scripts run.
// Usage: node index/build.js [--top 100] [--out data/index.json]
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { scanPath } = require('../src/scan');
const { ROLLUP_VERSION, ROLLUP_COMMIT } = require('../src/rules');
const { UA, isCandidate, topByDownloads, summarise } = require('./lib');

const REG = 'https://registry.npmjs.org';

async function getJson(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' } });
      if (r.ok) return r.json();
      if (r.status === 404) return null;
    } catch { /* retry */ }
    await new Promise((s) => setTimeout(s, 1500 * (i + 1)));
  }
  throw new Error(`GET ${url} failed`);
}

async function search(text, max) {
  const out = [];
  for (let from = 0; from < max; from += 250) {
    const d = await getJson(`${REG}/-/v1/search?text=${encodeURIComponent(text)}&size=250&from=${from}&popularity=1.0`);
    if (!d || !d.objects.length) break;
    for (const o of d.objects) out.push({ ...o.package, weekly: (o.downloads && o.downloads.weekly) || 0 });
    if (d.objects.length < 250) break;
  }
  return out;
}

async function candidates() {
  const seen = new Map();
  for (const p of [...await search('keywords:rollup-plugin', 1000), ...await search('scope:rollup', 250)]) {
    if (isCandidate(p) && !seen.has(p.name)) seen.set(p.name, p);
  }
  return [...seen.values()];
}

async function scanOne(name) {
  const doc = await getJson(`${REG}/${name.replace('/', '%2f')}`);
  if (!doc || !doc['dist-tags'] || !doc['dist-tags'].latest) return null;
  const version = doc['dist-tags'].latest;
  const meta = doc.versions[version];
  if (doc.deprecated || meta.deprecated) return { name, version, deprecated: true };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'r5i-'));
  try {
    const r = await fetch(meta.dist.tarball, { headers: { 'user-agent': UA } });
    if (!r.ok) throw new Error(`tarball ${r.status}`);
    const tgz = path.join(dir, 'p.tgz');
    fs.writeFileSync(tgz, Buffer.from(await r.arrayBuffer()));
    // Some old tarballs have directories without the x bit: delay their modes, then make them readable.
    execFileSync('tar', ['-xzf', tgz, '-C', dir, '--no-same-owner', '--no-same-permissions', '--delay-directory-restore'], { stdio: 'ignore' });
    execFileSync('chmod', ['-R', 'u+rwX', dir], { stdio: 'ignore' });
    const root = fs.readdirSync(dir).map((n) => path.join(dir, n)).find((p) => fs.statSync(p).isDirectory());
    if (!root) throw new Error('empty tarball');
    // Published packages: scan dist/, skip the package.json/CI checks (the peer range is reported separately).
    const res = scanPath(root, { includeDist: true });
    return summarise(name, version, meta, res.findings, res.scanned);
  } finally {
    try { execFileSync('chmod', ['-R', 'u+rwX', dir], { stdio: 'ignore' }); } catch { /* best effort */ }
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function main(argv) {
  const top = Number(argv[argv.indexOf('--top') + 1]) || 100;
  const out = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : path.join(__dirname, '..', 'data', 'index.json');
  const all = await candidates();
  const weekly = Object.fromEntries(all.map((p) => [p.name, p.weekly]));
  const list = topByDownloads(all, weekly, top * 1.2 | 0);
  const plugins = [];
  const skipped = [];
  for (const p of list) {
    if (plugins.length >= top) break;
    try {
      const e = await scanOne(p.name);
      if (!e) { skipped.push({ name: p.name, reason: 'not found' }); continue; }
      if (e.deprecated) { skipped.push({ name: p.name, reason: 'deprecated on npm' }); continue; }
      e.weeklyDownloads = p.downloads;
      plugins.push(e);
      process.stderr.write(`${plugins.length}. ${e.name}@${e.version} ${e.status}\n`);
    } catch (err) {
      skipped.push({ name: p.name, reason: String(err.message).slice(0, 120) });
    }
  }
  const byStatus = {};
  for (const e of plugins) byStatus[e.status] = (byStatus[e.status] || 0) + 1;
  const data = {
    generated: new Date().toISOString(),
    rules: { rollupVersion: ROLLUP_VERSION, rollupCommit: ROLLUP_COMMIT },
    candidates: all.length,
    byStatus,
    plugins,
    skipped,
  };
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(data, null, 1) + '\n');
  process.stderr.write(`${plugins.length} plugins, ${skipped.length} skipped, of ${all.length} candidates -> ${out}\n`);
}

if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e); process.exitCode = 1; });
module.exports = { scanOne };
