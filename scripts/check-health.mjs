#!/usr/bin/env node
// Daily bot check. It never edits data/: it writes status/health.json and
// status/issues.json, and the workflow opens one issue per new problem.
//
// What "healthy" means here is narrow on purpose: the site answers, the public
// /models endpoint answers, and a watched pricing page still says what it said.
// Whether the free terms are still the same is a human decision (last_verified).
//
//   node scripts/check-health.mjs                 check everything
//   node scripts/check-health.mjs --only=groq,kaggle-notebooks
//   node scripts/check-health.mjs --dry           print, write nothing
//   node scripts/check-health.mjs --offline       fake responses (for tests without network)
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, REPO_URL, loadEntries, publicEntries } from './lib/data.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const TIMEOUT_MS = Number(args.timeout || 15000);
const CONCURRENCY = Number(args.concurrency || 8);
const UA = `awesome-free-ai-healthcheck/1.0 (+${REPO_URL})`;
const FAIL_LIMIT = 3;

const statusPath = join(ROOT, 'status', 'health.json');
const previous = existsSync(statusPath) ? JSON.parse(readFileSync(statusPath, 'utf8')) : { results: {} };

let entries = publicEntries(loadEntries());
if (args.only) {
  const only = new Set(String(args.only).split(','));
  entries = entries.filter((e) => only.has(e.id));
}

// Codes that mean "a bot was refused", not "the service is gone". Many sites
// put a bot challenge in front of the home page; counting that as a failure
// would flood the tracker with false alarms.
const BLOCKED = new Set([401, 403, 405, 406, 429, 503]);

async function get(url, { text = false } = {}) {
  if (args.offline) {
    return { code: 200, ok: true, kind: 'ok', body: text ? `offline body for ${url}` : '' };
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { redirect: 'follow', signal: ctrl.signal, headers: { 'user-agent': UA, accept: text ? 'text/html,application/json;q=0.9,*/*;q=0.8' : '*/*' } });
    const body = text ? await res.text() : '';
    if (!text) res.body?.cancel?.();
    const kind = res.ok ? 'ok' : BLOCKED.has(res.status) ? 'blocked' : 'error';
    return { code: res.status, ok: res.ok, kind, body };
  } catch (err) {
    const code = err.cause?.code;
    // Some sites (e.g. gemini.google.com) send headers larger than Node's
    // default limit. The service answered; the fetcher just cannot read it,
    // so treat it like a bot block instead of downtime.
    const kind = code === 'UND_ERR_HEADERS_OVERFLOW' ? 'blocked' : 'error';
    return { code: 0, ok: false, kind, error: err.name === 'AbortError' ? 'timeout' : String(code || err.message).slice(0, 120) };
  } finally {
    clearTimeout(timer);
  }
}

async function getWithRetry(url, opts) {
  const first = await get(url, opts);
  if (first.kind !== 'error') return first;
  await new Promise((r) => setTimeout(r, 2000));
  return get(url, opts);
}

const normalize = (html) => html
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

async function check(e) {
  const prev = previous.results?.[e.id] || {};
  const result = { checked_at: new Date().toISOString() };

  const site = await getWithRetry(e.url);
  result.url = { code: site.code, kind: site.kind, ...(site.error ? { error: site.error } : {}) };
  let failed = site.kind === 'error';

  if (e.api?.base_url && e.api.openai_compatible && (e.api.keyless || e.api.models_endpoint_public)) {
    const models = await getWithRetry(e.api.base_url.replace(/\/+$/, '') + '/models');
    result.api = { code: models.code, kind: models.kind, ...(models.error ? { error: models.error } : {}) };
    if (models.kind === 'error') failed = true;
  }

  if (e.watch?.url) {
    const page = await getWithRetry(e.watch.url, { text: true });
    if (page.kind === 'ok') {
      const text = normalize(page.body);
      const hash = createHash('sha256').update(text).digest('hex').slice(0, 16);
      const missing = (e.watch.contains || []).filter((p) => !text.toLowerCase().includes(p.toLowerCase()));
      result.watch = { hash, changed: Boolean(prev.watch?.hash && prev.watch.hash !== hash), missing };
    } else {
      result.watch = { ...(prev.watch || {}), changed: false, missing: prev.watch?.missing || [], fetch: page.kind };
    }
  }

  result.consecutive_failures = failed ? (prev.consecutive_failures || 0) + 1 : 0;
  return result;
}

async function pool(items, fn, n) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx]);
    }
  }));
  return out;
}

const results = await pool(entries, check, CONCURRENCY);
const next = { checked_at: new Date().toISOString(), results: { ...(args.only ? previous.results : {}) } };
const issues = [];

entries.forEach((e, i) => {
  const r = results[i];
  next.results[e.id] = r;
  const file = `data/${e.category}/${e.id}.yaml`;
  const prevFails = previous.results?.[e.id]?.consecutive_failures || 0;
  if (r.consecutive_failures === FAIL_LIMIT && prevFails < FAIL_LIMIT) {
    issues.push({
      id: e.id,
      title: `[health] ${e.name} unreachable ${FAIL_LIMIT} days in a row`,
      labels: ['health', 'needs-verification'],
      body: `The daily check could not reach **${e.name}** ${FAIL_LIMIT} times in a row.\n\n- Site: ${e.url} → ${r.url.code || r.url.error}\n${r.api ? `- API: ${e.api.base_url}/models → ${r.api.code || r.api.error}\n` : ''}\nIt now shows as 🔴 down. Open the site by hand: if the free offer is gone, set \`status: dead\` in \`${file}\` and add it to \`data/_graveyard.yaml\`; if it works, close this issue.`,
    });
  }
  if (r.watch?.changed) {
    issues.push({
      id: e.id,
      title: `[change] ${e.name} pricing page changed`,
      labels: ['change', 'needs-verification'],
      body: `The watched page ${e.watch.url} changed since the last check.\n\nRe-read the free terms. If they changed, update \`limits\`, \`evidence\` and \`last_verified\` in \`${file}\` (set \`status: changed\` for 14 days if the change is material). If nothing relevant changed, close this issue.`,
    });
  }
  // Only phrases that newly disappeared this run are candidates. A phrase
  // that was already missing last run was already reported; re-issuing it
  // every day is what flooded the tracker with duplicates.
  const prevMissing = previous.results?.[e.id]?.watch?.missing || [];
  const newMissing = (r.watch?.missing || []).filter((m) => !prevMissing.includes(m));
  if (newMissing.length) {
    issues.push({
      id: e.id,
      title: `[change] ${e.name} no longer mentions: ${newMissing.join(', ')}`,
      labels: ['change', 'needs-verification'],
      body: `The watched page ${e.watch.url} no longer contains ${newMissing.map((m) => `"${m}"`).join(', ')}. The free tier may have changed or moved. Check and update \`${file}\`.`,
    });
  }
});

const summary = {
  checked: entries.length,
  ok: results.filter((r) => r.url.kind === 'ok').length,
  blocked: results.filter((r) => r.url.kind === 'blocked').length,
  failing: results.filter((r) => r.consecutive_failures > 0).length,
  down: results.filter((r) => r.consecutive_failures >= FAIL_LIMIT).length,
  new_issues: issues.length,
};

if (args.dry) {
  console.log(JSON.stringify({ summary, issues }, null, 2));
} else {
  mkdirSync(join(ROOT, 'status'), { recursive: true });
  writeFileSync(statusPath, JSON.stringify(next, null, 2) + '\n');
  writeFileSync(join(ROOT, 'status', 'issues.json'), JSON.stringify(issues, null, 2) + '\n');
  console.log(`Checked ${summary.checked}: ${summary.ok} ok, ${summary.blocked} blocked for bots, ${summary.failing} failing, ${summary.down} down, ${summary.new_issues} new issue(s).`);
}
