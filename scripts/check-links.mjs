#!/usr/bin/env node
// Checks the links in the README files (or the files given) without extra packages.
//   npm run links                         every README in README_FILE
//   npm run links -- CONTRIBUTING.md      other files
//   npm run links -- --include-own        also this repo's own site and GitHub URLs
//                                          (only useful after task 01, once they exist)
// Relative links must point to a file in the repo. External links:
//   ok       2xx or 3xx
//   blocked  401, 403, 429, 999: the site refuses bots; check by hand if it matters
//   down     5xx, timeout, network error: try again later
//   broken   404 or 410: fix it
// Exits 1 only for broken links and missing files.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { ROOT, SITE_URL, REPO_URL, RAW_URL, README_FILE } from './lib/data.mjs';

const argv = process.argv.slice(2);
const includeOwn = argv.includes('--include-own');
const files = argv.filter((a) => !a.startsWith('--'));
const targets = (files.length ? files : Object.values(README_FILE)).map((f) => resolve(ROOT, f));
const own = [SITE_URL, REPO_URL, RAW_URL, REPO_URL.replace('https://github.com/', 'https://img.shields.io/github/')];

const external = new Map(); // url -> first file it was seen in
const missing = [];
for (const file of targets) {
  if (!existsSync(file)) { missing.push(`${file} (file to check does not exist)`); continue; }
  const text = readFileSync(file, 'utf8');
  const urls = [
    ...[...text.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)].map((m) => m[1]),
    ...[...text.matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]),
    ...[...text.matchAll(/srcset="([^"\s]+)/g)].map((m) => m[1]),
  ].map((u) => u.replace(/&amp;/g, '&'));
  for (const u of urls) {
    if (/^(mailto:|tel:|#|data:)/.test(u)) continue;
    if (/^https?:\/\//.test(u)) {
      if (!includeOwn && own.some((o) => u.startsWith(o))) continue;
      if (!external.has(u)) external.set(u, file);
    } else {
      const path = decodeURIComponent(u.split('#')[0].split('?')[0]);
      if (path && !existsSync(join(dirname(file), path))) missing.push(`${u} (in ${file.replace(ROOT + '/', '')})`);
    }
  }
}

async function check(url) {
  const opts = { redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (compatible; awesome-free-ai link check)' } };
  for (const method of ['HEAD', 'GET']) {
    try {
      const res = await fetch(url, { ...opts, method, signal: AbortSignal.timeout(15000) });
      if (method === 'HEAD' && [403, 404, 405, 501].includes(res.status)) continue; // many servers mishandle HEAD
      return res.status;
    } catch (e) {
      if (method === 'GET') return e.name === 'TimeoutError' ? 'timeout' : 'network';
    }
  }
  return 'network';
}
const kind = (s) => (typeof s !== 'number' ? 'down' : s < 400 ? 'ok' : [404, 410].includes(s) ? 'broken' : [401, 403, 429, 999].includes(s) ? 'blocked' : 'down');

const queue = [...external.keys()];
const results = [];
await Promise.all(Array.from({ length: 8 }, async () => {
  while (queue.length) {
    const url = queue.shift();
    const status = await check(url);
    results.push({ url, status, kind: kind(status), file: external.get(url).replace(ROOT + '/', '') });
  }
}));

const by = (k) => results.filter((r) => r.kind === k);
console.log(`${results.length} external links: ${by('ok').length} ok, ${by('blocked').length} blocked, ${by('down').length} down, ${by('broken').length} broken`);
for (const k of ['broken', 'down', 'blocked']) for (const r of by(k)) console.log(`${k.padEnd(7)} ${String(r.status).padEnd(7)} ${r.url}  (${r.file})`);
if (missing.length) console.log(`\nMissing files:\n- ${missing.join('\n- ')}`);
process.exit(by('broken').length || missing.length ? 1 : 0);
