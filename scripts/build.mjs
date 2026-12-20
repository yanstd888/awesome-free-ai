#!/usr/bin/env node
// Builds every generated file from data/:
//   README.md, README.id.md, README.zh-CN.md
//   dist/free-ai.json, dist/providers.json, dist/llms.txt, dist/badges/*.json, dist/9routerx/*
//   public/  static site for GitHub Pages, including one Open Graph image per page
// Output is deterministic: the same data gives byte-identical files.
//   node scripts/build.mjs            write everything
//   node scripts/build.mjs --no-og    skip Open Graph images (fast local builds)
//   node scripts/build.mjs --check    exit 1 if committed generated files are stale (local check; skips the site)
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import {
  ROOT, REPO_URL, SITE_URL, RAW_URL, LANGS, REPO_SLUG, ORG_INFO,
  loadEntries, loadCategories, loadMeta, loadHealth,
  displayStatus, sortEntries, publicEntries,
} from './lib/data.mjs';
import { renderSite } from './lib/site.mjs';

const CHECK = process.argv.includes('--check');
const OG = !process.argv.includes('--no-og');
const strings = JSON.parse(readFileSync(join(ROOT, 'i18n', 'strings.json'), 'utf8'));
const categories = loadCategories();
const health = loadHealth();
const all = loadEntries();
const entries = publicEntries(all);
const quickPicks = loadMeta('quick-picks');
const graveyard = loadMeta('graveyard');

// "Updated" comes from the data and the last bot run, never from the clock,
// so a rebuild with no change produces no diff.
const updated = [
  ...all.map((e) => e.last_verified).filter(Boolean),
  ...all.map((e) => e.added).filter(Boolean),
  health.checked_at ? health.checked_at.slice(0, 10) : null,
].filter(Boolean).sort().at(-1);

const byCat = new Map(categories.map((c) => [c.id, []]));
for (const e of entries) byCat.get(e.category)?.push(e);
for (const [k, v] of byCat) byCat.set(k, sortEntries(v, health));
const liveCats = categories.filter((c) => byCat.get(c.id)?.length);

const outputs = new Map();
const out = (rel, content) => outputs.set(rel, content);

// ------------------------------------------------------------------ helpers
const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
const t = (lang, key, vars = {}) => {
  let s = strings[lang]?.[key] ?? strings.en[key] ?? key;
  for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v);
  return s;
};
const loc = (obj, lang) => (obj && typeof obj === 'object' ? obj[lang] ?? obj.en : obj);
const summaryOf = (e, lang) => (lang !== 'en' && e.summary_i18n?.[lang]) || e.summary;
const OPEN_CATS = new Set(['local', 'agents', 'gateways']);
const verifiedOf = (list) => list.filter((e) => displayStatus(e, health) === 'active');
const pageUrl = (e) => `${SITE_URL}/s/${e.id}/`;

function needs(e, lang) {
  const r = e.requires || {};
  if (e.free_type === 'open-source') return '';
  const parts = [];
  if (r.account === false || e.api?.keyless) parts.push(t(lang, 'needs_nosignup'));
  else if (r.credit_card === false) parts.push(t(lang, 'needs_nocard'));
  if (r.credit_card === true) parts.push(t(lang, 'needs_card'));
  if (r.phone === true) parts.push(t(lang, 'needs_phone'));
  if (r.other) parts.push(cell(r.other));
  return parts.join(', ') || t(lang, 'needs_unknown');
}
function checked(e, lang) {
  const st = displayStatus(e, health);
  if (st === 'active' || st === 'changed') return e.last_verified;
  if (st === 'down') return t(lang, 'down');
  return t(lang, 'not_yet');
}
function nameCell(e, lang) {
  return `[${cell(e.name)}](${pageUrl(e)})${e.affiliation === 'maintainer' ? ` ${t(lang, 'maintainers')}` : ''}`;
}

function table(cat, list, lang) {
  const L = (k) => t(lang, k);
  if (OPEN_CATS.has(cat)) {
    const rows = list.map((e) => `| ${nameCell(e, lang)} | ${cell(summaryOf(e, lang))} | ${cell(e.open_source?.license || '')} | ${checked(e, lang)} |`);
    return [`| ${L('col_name')} | ${L('col_free')} | ${L('col_license')} | ${L('col_checked')} |`, '| --- | --- | --- | --- |', ...rows].join('\n');
  }
  if (cat === 'llm-api') {
    const rows = list.map((e) => {
      const api = e.api ? (e.api.openai_compatible ? L('api_openai') : L('api_own')) : '';
      const nrx = e.ninerouterx_id ? L('nrx_builtin') : e.api?.openai_compatible && e.api?.base_url ? L('nrx_import') : '';
      return `| ${nameCell(e, lang)} | ${cell(summaryOf(e, lang))} | ${cell(e.limits || L('not_published'))} | ${needs(e, lang)} | ${api} | ${nrx} | ${checked(e, lang)} |`;
    });
    return [`| ${L('col_name')} | ${L('col_free')} | ${L('col_limits')} | ${L('col_needs')} | ${L('col_api')} | ${L('col_9rx')} | ${L('col_checked')} |`, '| --- | --- | --- | --- | --- | --- | --- |', ...rows].join('\n');
  }
  const rows = list.map((e) => `| ${nameCell(e, lang)} | ${cell(summaryOf(e, lang))} | ${cell(e.limits || L('not_published'))} | ${needs(e, lang)} | ${checked(e, lang)} |`);
  return [`| ${L('col_name')} | ${L('col_free')} | ${L('col_limits')} | ${L('col_needs')} | ${L('col_checked')} |`, '| --- | --- | --- | --- | --- |', ...rows].join('\n');
}

/** A monospaced receipt of the catalog: one line per category, every price $0.00. */
function receiptBlock(lang) {
  const width = 52;
  const line = (left, right) => `${left}${' '.repeat(Math.max(1, width - left.length - right.length))}${right}`;
  const verified = verifiedOf(entries).length;
  const head = t(lang, 'receipt_head');
  const lines = [
    line(head, updated),
    '-'.repeat(width),
    ...liveCats.map((c) => line(`${String(byCat.get(c.id).length).padStart(3)}  ${loc(c.title, lang === 'zh-CN' ? 'en' : lang)}`, '$0.00')),
    '-'.repeat(width),
    line(`${String(entries.length).padStart(3)}  ${t(lang, 'receipt_services')}`, ''),
    line(`${String(verified).padStart(3)}  ${t(lang, 'receipt_verified')}`, ''),
    line(t(lang, 'receipt_total'), '$0.00'),
  ];
  return '```text\n' + lines.map((l) => l.trimEnd()).join('\n') + '\n```';
}

// ------------------------------------------------------------------ README
const README_FILE = { en: 'README.md', id: 'README.id.md', 'zh-CN': 'README.zh-CN.md' };

function readme(lang) {
  const L = (k, v) => t(lang, k, v);
  const total = entries.length;
  const badge = (name) => `https://img.shields.io/endpoint?url=${encodeURIComponent(`${RAW_URL}/dist/badges/${name}.json`)}&style=flat-square`;
  const langs = LANGS.map((l) => (l === lang ? `<b>${strings[l].lang_name}</b>` : `<a href="${README_FILE[l]}">${strings[l].lang_name}</a>`)).join(', ');
  const nrx = (byCat.get('llm-api') || []).filter((e) => e.ninerouterx_id).length;
  const parts = [];

  parts.push('<!-- Generated by scripts/build.mjs from data/. Edit the YAML files and run `npm run build`; do not edit this file by hand. -->');
  parts.push(`<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/banner-dark.svg">
  <img alt="${cell(L('banner_alt'))}" src="assets/banner-light.svg" width="100%">
</picture>`);
  parts.push(`# Awesome Free AI\n\n${L('intro')}`);
  parts.push(`[![Awesome](https://awesome.re/badge-flat2.svg)](https://awesome.re)
[![Services](${badge('services')})](${SITE_URL}/)
[![Verified](${badge('verified')})](${SITE_URL}/methodology/)
[![Last bot check](${badge('checked')})](${REPO_URL}/actions/workflows/health-check.yml)
[![Telegram](https://img.shields.io/badge/telegram-%40${ORG_INFO.telegram.replace(/_/g, '__')}-4B37D1?style=flat-square&logo=telegram&logoColor=white)](https://t.me/${ORG_INFO.telegram})

**[${L('links_website')}](${SITE_URL}/)** | [${L('links_json')}](dist/free-ai.json) | [llms.txt](dist/llms.txt) | [${L('links_import')}](dist/9routerx/) | [${L('links_telegram')}](https://t.me/${ORG_INFO.telegram})

<sub>${L('read_in')}: ${langs}</sub>`);
  parts.push(`## ${L('receipt_title')}\n\n${receiptBlock(lang)}\n\n**${L('jump_to')}:** ${liveCats.map((c) => `[${loc(c.title, lang)}](#${c.id})`).join(', ')}, [${L('graveyard_title')}](#graveyard)`);
  if (existsSync(join(ROOT, 'assets', 'demo.gif'))) {
    parts.push(`## ${L('site_title')}\n\n${L('site_text', { n: total, site: `${SITE_URL}/` })}\n\n<a href="${SITE_URL}/"><img src="assets/demo.gif" alt="${cell(L('demo_alt'))}" width="100%"></a>`);
  }
  parts.push(`## ${L('agent_title')}\n\n${L('agent_text')}`);

  const picks = quickPicks
    .map((p) => ({ ...p, entry: entries.find((e) => e.id === p.id) }))
    .filter((p) => p.entry && displayStatus(p.entry, health) === 'active');
  if (picks.length) {
    parts.push(`## ${L('quick_title')}\n\n${L('quick_intro')}\n\n| ${L('quick_need')} | ${L('quick_pick')} | ${L('quick_why')} |\n| --- | --- | --- |\n${picks.map((p) => `| ${cell(loc(p.need, lang))} | [${cell(p.entry.name)}](${pageUrl(p.entry)}) | ${cell(loc(p.why, lang))} |`).join('\n')}`);
  }
  parts.push(`## ${L('how_title')}\n\n1. ${L('how_1')}\n2. ${L('how_2')}\n3. ${L('how_3')}\n\n[${L('how_more')}](${SITE_URL}/methodology/)`);
  parts.push(`## ${L('router_title')}\n\n${L('router_text', { nrx })}\n\n\`\`\`bash\nnpm install -g 9routerx && 9routerx\n\`\`\`\n\n${L('router_more')}`);

  for (const c of liveCats) {
    const list = byCat.get(c.id);
    const ver = verifiedOf(list).length;
    const stats = c.id === 'llm-api'
      ? L('cat_stats_llm', { n: list.length, nrx, verified: ver })
      : L('cat_stats', { n: list.length, verified: ver });
    parts.push(`<a id="${c.id}"></a>\n\n## ${loc(c.title, lang)}\n\n${loc(c.blurb, lang)} ${stats} [${L('cat_link')}](${SITE_URL}/c/${c.id}/).\n\n${table(c.id, list, lang)}`);
  }

  if (graveyard.length) {
    parts.push(`<a id="graveyard"></a>\n\n## ${L('graveyard_title')}\n\n${L('graveyard_text')}\n\n| ${L('col_name')} | ${L('graveyard_what')} | ${L('graveyard_when')} |\n| --- | --- | --- |\n${graveyard.map((g) => `| ${cell(g.name)} | ${cell(g.what)} [source](${g.source}) | ${cell(g.ended || '')} |`).join('\n')}`);
  }
  parts.push(`## ${L('contrib_title')}\n\n1. ${L('contrib_1')}\n2. ${L('contrib_2')}\n3. ${L('contrib_3')}\n\n${L('contrib_issue', { repo: REPO_URL })}`);
  parts.push(`## ${L('community_title')}\n\n${L('community')}\n\n${L('sponsor')}`);
  parts.push(`## ${L('stars_title')}\n\n<a href="https://star-history.com/#${REPO_SLUG}&Date"><picture><source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=${REPO_SLUG}&type=Date&theme=dark"><img alt="Star history of ${REPO_SLUG}" src="https://api.star-history.com/svg?repos=${REPO_SLUG}&type=Date" width="600"></picture></a>`);
  parts.push(`## ${L('disclaimer_title')}\n\n${L('disclaimer')}\n\n## ${L('license_title')}\n\n${L('license')}\n\n<sub>${L('updated')}: ${updated}</sub>`);
  return parts.join('\n\n') + '\n';
}

for (const lang of LANGS) out(README_FILE[lang], readme(lang));

// ------------------------------------------------------------------ dist/
const publicEntry = (e) => ({ ...e, display_status: displayStatus(e, health), bot_checked_at: health.results?.[e.id]?.checked_at ?? null, page_url: pageUrl(e) });
const counts = Object.fromEntries(categories.map((c) => [c.id, byCat.get(c.id)?.length || 0]));
const verifiedCount = verifiedOf(entries).length;

out('dist/free-ai.json', JSON.stringify({
  name: 'awesome-free-ai',
  version: 1,
  repo: REPO_URL,
  site: SITE_URL,
  updated,
  bot_checked_at: health.checked_at,
  counts: { total: entries.length, verified: verifiedCount, by_category: counts },
  categories: categories.map((c) => ({ id: c.id, title: c.title.en, h1: c.h1, page_url: `${SITE_URL}/c/${c.id}/` })),
  entries: categories.flatMap((c) => (byCat.get(c.id) || []).map(publicEntry)),
  graveyard,
}, null, 2) + '\n');

const llm = byCat.get('llm-api') || [];
out('dist/providers.json', JSON.stringify({
  version: 1,
  updated,
  note: 'Free LLM API providers. ninerouterx_id is set when 9RouterX has the provider built in.',
  providers: llm.map((e) => ({
    id: e.id, name: e.name, url: e.url, page_url: pageUrl(e), signup_url: e.signup_url ?? null,
    base_url: e.api?.base_url ?? null, openai_compatible: !!e.api?.openai_compatible, keyless: !!e.api?.keyless,
    ninerouterx_id: e.ninerouterx_id ?? null, free_type: e.free_type, limits: e.limits ?? null,
    requires: e.requires ?? null, tos: e.tos, data_use: e.data_use ?? null,
    status: displayStatus(e, health), last_verified: e.last_verified,
  })),
}, null, 2) + '\n');

// 9RouterX import files: the dashboard's Providers → Import accepts a
// `.9routerx.json` ShareFile ({version:1, links:[…]}) of at most 8 providers
// (web/src/lib/providerShare.ts). Built-in providers are not exported.
const exportable = llm.filter((e) => !e.ninerouterx_id && e.api?.openai_compatible && e.api?.base_url && e.status !== 'dead');
const chunks = [];
for (let i = 0; i < exportable.length; i += 8) chunks.push(exportable.slice(i, i + 8));
chunks.forEach((chunk, i) => {
  const links = chunk.map((e) => ({
    prov: `openai-compatible-chat-${e.api.prefix || e.id}`,
    url: e.api.base_url,
    api: [],
    keys: [],
    models: 'free',
    prefix: e.api.prefix || e.id,
    name: e.name,
    note: `${e.summary} ${e.limits ? `Limits: ${e.limits}.` : ''} Signup: ${e.signup_url || e.url}`.slice(0, 200),
    type: 'openai-compatible',
    apiType: 'chat',
  }));
  out(`dist/9routerx/free-pack-${String(i + 1).padStart(2, '0')}.9routerx.json`, JSON.stringify({ version: 1, links }, null, 2) + '\n');
});
out('dist/9routerx/builtin.json', JSON.stringify({
  version: 1,
  note: 'Providers from this list that 9RouterX already has built in. Add your free key in the dashboard under Providers.',
  providers: llm.filter((e) => e.ninerouterx_id).map((e) => ({ id: e.id, name: e.name, ninerouterx_id: e.ninerouterx_id, signup_url: e.signup_url ?? e.url, limits: e.limits ?? null, status: displayStatus(e, health) })),
}, null, 2) + '\n');
out('dist/9routerx/README.md', `# 9RouterX import files

Generated from \`data/llm-api/\`. Do not edit by hand.

- **builtin.json**: ${llm.filter((e) => e.ninerouterx_id).length} providers that [9RouterX](https://github.com/yanstd888/9routerx) already has built in. Open the dashboard, go to Providers, find the provider and paste your free key.
- **free-pack-NN.9routerx.json**: ${exportable.length} OpenAI-compatible providers that are not built in, in ${chunks.length} file(s) of at most 8. In the dashboard, open Providers, choose Import and drop a file. Add your key after import; the files carry no credentials.
`);

const badge = (label, message, color) => JSON.stringify({ schemaVersion: 1, label, message, color }) + '\n';
out('dist/badges/services.json', badge('free AI services', String(entries.length), '16171A'));
out('dist/badges/verified.json', badge('verified', `${verifiedCount}/${entries.length}`, '4B37D1'));
out('dist/badges/checked.json', badge('bot check', health.checked_at ? health.checked_at.slice(0, 10) : 'pending', health.checked_at ? '4B37D1' : 'lightgrey'));

// llms.txt (https://llmstxt.org). Google says it does not use it; it is cheap
// and some agents read it, so it stays (see research/seo-geo-2026.md).
const llmsLines = [
  '# Awesome Free AI',
  '',
  `> Curated, machine-readable list of free AI services: ${entries.length} entries across ${liveCats.map((c) => c.title.en.toLowerCase()).join(', ')}. Each entry states what is free, the published limits, requirements, the source, and when a person last verified it. Updated ${updated}.`,
  '',
  `- Full data (JSON): ${SITE_URL}/free-ai.json`,
  `- LLM providers only: ${RAW_URL}/dist/providers.json`,
  `- How entries are checked: ${SITE_URL}/methodology/`,
  '',
];
for (const c of liveCats) {
  llmsLines.push(`## ${c.h1}`, '');
  for (const e of byCat.get(c.id)) {
    const st = displayStatus(e, health);
    const bits = [e.summary];
    if (e.limits) bits.push(`Limits: ${e.limits}.`);
    if (e.requires?.credit_card === true) bits.push('Card required.');
    if (e.api?.base_url) bits.push(`Base URL: ${e.api.base_url}.`);
    bits.push(st === 'active' ? `Verified ${e.last_verified}.` : 'Not verified yet.');
    llmsLines.push(`- [${e.name}](${pageUrl(e)}): ${bits.join(' ')}`);
  }
  llmsLines.push('');
}
out('dist/llms.txt', llmsLines.join('\n'));

// ------------------------------------------------------------------ site
let siteInfo = { sitemap: [] };
if (!CHECK) {
  const { files, sitemap } = renderSite({ categories, byCat, entries, health, graveyard, updated, og: OG });
  for (const [rel, content] of files) out(rel, content);
  out('public/free-ai.json', outputs.get('dist/free-ai.json'));
  out('public/llms.txt', outputs.get('dist/llms.txt'));
  siteInfo = { sitemap };
}

// ------------------------------------------------------------------ write or check
function listFiles(dir) {
  const abs = join(ROOT, dir);
  if (!existsSync(abs)) return [];
  const res = [];
  for (const name of readdirSync(abs)) {
    const rel = `${dir}/${name}`;
    if (statSync(join(ROOT, rel)).isDirectory()) res.push(...listFiles(rel));
    else res.push(rel);
  }
  return res;
}
// Directories owned by the build: anything in them we did not generate is stale.
// public/ is a deploy artifact (gitignored); with --no-og its og/ folder is kept.
const OWNED = CHECK ? ['dist/9routerx', 'dist/badges'] : ['public', 'dist/9routerx', 'dist/badges'];
const extra = OWNED.flatMap(listFiles).filter((rel) => !outputs.has(rel) && !(!OG && rel.startsWith('public/og/')));

const same = (current, content) => current !== null && (Buffer.isBuffer(content) ? current.equals(content) : current.toString('utf8') === content);
const stale = [];
for (const [rel, content] of outputs) {
  const abs = join(ROOT, rel);
  const current = existsSync(abs) ? readFileSync(abs) : null;
  if (same(current, content)) continue;
  if (CHECK) stale.push(rel);
  else {
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
}
if (CHECK) {
  stale.push(...extra.map((r) => `${r} (should be deleted)`));
  if (stale.length) {
    console.error(`Generated files are out of date. Run \`npm run build\` and commit:\n  ${stale.slice(0, 20).join('\n  ')}${stale.length > 20 ? `\n  …and ${stale.length - 20} more` : ''}`);
    process.exit(1);
  }
  console.log('Generated files are up to date.');
} else {
  for (const rel of extra) rmSync(join(ROOT, rel));
  console.log(`Built ${outputs.size} files · removed ${extra.length} stale · ${entries.length} entries · ${verifiedCount} verified · ${siteInfo.sitemap.length} URLs in sitemap · updated ${updated}`.replaceAll(' · ', ', '));
}
