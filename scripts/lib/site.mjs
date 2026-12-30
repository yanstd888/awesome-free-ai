// Static site for GitHub Pages. Every page is complete HTML without
// JavaScript, so search engines and AI crawlers (which do not run scripts)
// read the same facts a visitor sees. Links are relative, so the site works
// under any base path (custom domain or user.github.io/awesome-free-ai).
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, SITE_URL, REPO_URL, RAW_URL, ORG_INFO, CONFIG, displayStatus, baseDomain, host } from './data.mjs';
import { measure, esc } from './brand.mjs';
import {
  indexableEntry, robotsMeta, answerFor, serviceTitle, serviceDescription, categoryTitle,
  homeLd, serviceLd, categoryLd, breadcrumbLd, humanDate, shortDate, FREE_TYPE_SHORT, evidenceLabel,
} from './seo.mjs';
import { ogService, ogCategory, ogPage, ogHome } from './og.mjs';

// ------------------------------------------------------------------ paths
/** Relative link from a page directory ("/s/groq/") to a site path ("/c/llm-api/"). */
function rel(from, to) {
  if (from === '/404.html') return `${SITE_URL}${to}`;
  const depth = from.split('/').filter(Boolean).length;
  const prefix = depth ? '../'.repeat(depth) : './';
  const target = to.replace(/^\//, '');
  return target ? prefix + target : prefix;
}

const ICON_SEARCH = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>';
const ICON_STAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>';
const MARK = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 3H26V27L23.5 29.5L21 27L18.5 29.5L16 27L13.5 29.5L11 27L8.5 29.5L6 27Z" fill="var(--field)" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M10.5 10H21.5M10.5 15H18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="20.5" cy="21" r="3.6" fill="var(--stamp)"/></svg>';

// Search Console and Bing Webmaster Tools ownership tags (home page only), from site.config.json.
function verificationMeta() {
  const v = CONFIG.verification || {};
  const ok = (t) => typeof t === 'string' && /^[\w-]{10,100}$/.test(t);
  return `${ok(v.google) ? `<meta name="google-site-verification" content="${v.google}">\n` : ''}${ok(v.bing) ? `<meta name="msvalidate.01" content="${v.bing}">\n` : ''}`;
}

// Avoids opening a sentence with a numeral ("0 of 12 are ...").
function verifiedText(n, total) {
  if (n === 0) return 'None are verified by a person yet';
  if (n === total) return total === 1 ? 'It is verified by a person' : `All ${total} are verified by a person`;
  return `A person has verified ${n} of them`;
}

// ------------------------------------------------------------------ layout
function layout({ path, title, description, robots, ogImage, ld = [], body, year, nav = '', updated }) {
  const url = `${SITE_URL}${path === '/404.html' ? '/404.html' : path}`;
  const r = (to) => rel(path, to);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="${robots}">
${robots.startsWith('noindex') ? '' : `<link rel="canonical" href="${url}">\n`}${path === '/' ? verificationMeta() : ''}<meta name="theme-color" content="#F4F5F2" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0F1012" media="(prefers-color-scheme: dark)">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Awesome Free AI">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE_URL}${ogImage}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
${updated ? `<meta property="article:modified_time" content="${updated}">` : ''}
<link rel="preload" href="${r('/assets/fonts/next-latin.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${r('/assets/css/site.css')}">
<link rel="icon" href="${r('/assets/favicon.svg')}" type="image/svg+xml">
<link rel="alternate" type="application/atom+xml" title="Awesome Free AI changes" href="${SITE_URL}/changes.xml">
<link rel="alternate" type="application/json" title="Awesome Free AI data" href="${SITE_URL}/free-ai.json">
${ld.map((o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`).join('\n')}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="site-head"><div class="wrap">
<a class="brand" href="${r('/')}">${MARK}<span>Awesome Free AI</span></a>
<nav class="site-nav" aria-label="Site">
<a class="opt" href="${r('/#catalog')}"${nav === 'browse' ? ' aria-current="page"' : ''}>Browse</a>
<a class="opt" href="${r('/methodology/')}"${nav === 'method' ? ' aria-current="page"' : ''}>How we check</a>
<a class="opt" href="${r('/changes/')}"${nav === 'changes' ? ' aria-current="page"' : ''}>Changes</a>
<a class="gh" href="${REPO_URL}">${ICON_STAR}<span>Star on GitHub</span></a>
</nav>
</div></header>
<main id="main">
${body}
</main>
${footer(path)}
<script src="${r('/assets/js/site.js')}" defer></script>
</body>
</html>
`;
}

let FOOTER_CATS = [];
let CAT_TITLES = {};
function footer(path) {
  const r = (to) => rel(path, to);
  return `<footer class="site-foot"><div class="wrap">
<div class="about">
<a class="brand" href="${r('/')}">${MARK}<span>Awesome Free AI</span></a>
<p style="margin-top:14px">A free, open catalog of free AI services. Every entry links its source and shows the day it was last checked. Maintained by the team behind <a href="https://github.com/yanstd888/9routerx">9RouterX</a> and <a href="https://std.ai.id">SuperToken</a>; their entries are labelled and follow the same rules. Data is CC0, code is MIT.</p>
</div>
<div><h2>Browse</h2><ul>
${FOOTER_CATS.map((c) => `<li><a href="${r(`/c/${c.id}/`)}">${esc(c.h1)}</a></li>`).join('\n')}
</ul></div>
<div><h2>Project</h2><ul>
<li><a href="${r('/methodology/')}">How we check</a></li>
<li><a href="${r('/changes/')}">Changes</a></li>
<li><a href="${r('/no-longer-free/')}">No longer free</a></li>
<li><a href="${r('/no-credit-card/')}">No credit card</a></li>
<li><a href="${r('/no-signup/')}">No signup</a></li>
<li><a href="${r('/openai-compatible/')}">OpenAI-compatible APIs</a></li>
<li><a href="${REPO_URL}">GitHub</a></li>
<li><a href="${SITE_URL}/free-ai.json">JSON data</a></li>
<li><a href="https://t.me/${ORG_INFO.telegram}">Telegram</a></li>
</ul></div>
</div></footer>`;
}

// ------------------------------------------------------------------ components
function stampHtml(l1, l2) {
  const s1 = 26;
  const s2 = 17;
  const w = Math.ceil(Math.max(measure(l1, s1, 800) + s1 * 0.08 * (l1.length - 1), measure(l2, s2, 700) + s2 * 0.06 * (l2.length - 1)) + 48);
  const h = 78;
  return `<svg class="stamp" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(`${l1} ${l2}`)}"><defs><filter id="ink" x="-5%" y="-10%" width="110%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.4" xChannelSelector="R" yChannelSelector="G"/></filter></defs><g filter="url(#ink)" fill="none" stroke="currentColor"><rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="10" stroke-width="3.2"/><rect x="8" y="8" width="${w - 16}" height="${h - 16}" rx="6" stroke-width="1.4"/><text x="${w / 2}" y="${h / 2 - 1}" text-anchor="middle" font-weight="800" font-size="${s1}" letter-spacing="${s1 * 0.08}" fill="currentColor" stroke="none">${esc(l1)}</text><text x="${w / 2}" y="${h / 2 + 23}" text-anchor="middle" font-weight="700" font-size="${s2}" letter-spacing="${s2 * 0.06}" fill="currentColor" stroke="none">${esc(l2)}</text></g></svg>`;
}

function needsTags(e) {
  const r = e.requires || {};
  const tags = [];
  if (e.free_type === 'open-source') tags.push(['Open source', '']);
  else {
    if (r.account === false || e.api?.keyless) tags.push(['No signup', 'good']);
    else if (r.credit_card === false) tags.push(['No card', 'good']);
    if (r.credit_card === true) tags.push(['Card needed', 'need']);
    if (r.phone === true) tags.push(['Phone needed', 'need']);
    if (e.free_type === 'trial') tags.push(['One-time', 'need']);
  }
  if (e.api?.openai_compatible) tags.push(['OpenAI API', '']);
  return tags.slice(0, 3).map(([t, c]) => `<span class="tag${c ? ` ${c}` : ''}">${t}</span>`).join('');
}

function checkCell(e, health) {
  const st = displayStatus(e, health);
  if (st === 'active') return `<div class="chk ok">Checked ${esc(shortDate(e.last_verified))}</div>`;
  if (st === 'changed') return `<div class="chk ok">Changed ${esc(shortDate(e.status_since || e.last_verified))}</div>`;
  if (st === 'down') return '<div class="chk down">Down</div>';
  return '<div class="chk">Not verified</div>';
}

function rowFlags(e, health) {
  const r = e.requires || {};
  return {
    nocard: r.credit_card === false || r.account === false || e.api?.keyless || e.free_type === 'open-source',
    nosignup: r.account === false || e.api?.keyless || e.free_type === 'open-source',
    openai: Boolean(e.api?.openai_compatible),
    nrx: Boolean(e.ninerouterx_id),
    oss: e.free_type === 'open-source',
    verified: displayStatus(e, health) === 'active',
  };
}

function row(e, path, health) {
  const f = rowFlags(e, health);
  // What a visitor might type: the visible labels as well as the data behind them.
  const words = [
    e.name, e.summary, e.limits, ...(e.models || []), ...(e.tags || []),
    CAT_TITLES[e.category] || e.category, FREE_TYPE_SHORT[e.free_type], accessText(e), host(e.url),
    f.openai && 'openai compatible api', f.nocard && 'no card no credit card', f.nosignup && 'no signup no account',
    f.oss && 'open source', f.nrx && '9routerx', e.free_type === 'trial' && 'one time trial',
  ];
  const text = words.filter(Boolean).join(' ').toLowerCase();
  const data = Object.entries(f).map(([k, v]) => `data-${k}="${v ? 1 : 0}"`).join(' ');
  const lim = e.free_type === 'open-source'
    ? `<div class="lim">${esc(e.open_source?.license || 'Open source')}</div>`
    : e.limits ? `<div class="lim">${esc(e.limits)}</div>` : '<div class="lim none">Limits not published</div>';
  return `<li class="row" data-cat="${e.category}" ${data} data-text="${esc(text)}">
<div class="main"><a class="name" href="${rel(path, `/s/${e.id}/`)}">${esc(e.name)}</a>${e.affiliation === 'maintainer' ? '<span class="by">by the maintainers</span>' : ''}<span class="sum">${esc(e.summary)}</span></div>
${lim}
<div class="tags">${needsTags(e)}</div>
${checkCell(e, health)}
</li>`;
}

function chipsHtml(scope) {
  const list = [
    ['nocard', 'No card'],
    ['nosignup', 'No signup'],
    ['openai', 'OpenAI-compatible'],
    ['nrx', 'In 9RouterX'],
    ['oss', 'Open source'],
    ['verified', 'Verified'],
  ].filter(([f]) => !(scope && scope !== 'llm-api' && (f === 'openai' || f === 'nrx')));
  return `<div class="filters" role="group" aria-label="Filters">${list.map(([f, l]) => `<button class="chip" type="button" data-f="${f}" aria-pressed="false">${l}</button>`).join('')}</div>`;
}

function catalogHtml({ path, categories, byCat, health, scope, heading, intro, total }) {
  const cats = scope ? categories.filter((c) => c.id === scope) : categories.filter((c) => byCat.get(c.id)?.length);
  const tabs = scope
    ? ''
    : `<nav class="tabs" aria-label="Categories"><a class="tab" href="${rel(path, '/#catalog')}" data-cat="" aria-current="true">All<span class="n">${total}</span></a>${cats.map((c) => `<a class="tab" href="${rel(path, `/c/${c.id}/`)}" data-cat="${c.id}" aria-current="false">${esc(c.title.en)}<span class="n">${byCat.get(c.id).length}</span></a>`).join('')}</nav>`;
  const groups = cats.map((c) => `<div class="group" id="${c.id}">
${scope ? '' : `<h3><a href="${rel(path, `/c/${c.id}/`)}">${esc(c.title.en)}</a></h3><p class="blurb">${esc(c.blurb.en)}</p>`}
<ul class="rows">
${byCat.get(c.id).map((e) => row(e, path, health)).join('\n')}
</ul></div>`).join('\n');
  const n = cats.reduce((a, c) => a + byCat.get(c.id).length, 0);
  return `<section class="catalog" id="catalog" data-catalog${scope ? ` data-scope="${scope}"` : ''} aria-labelledby="catalog-title"><div class="wrap">
<div class="catalog-head"><div><h2 id="catalog-title">${esc(heading)}</h2>${intro ? `<p class="muted">${intro}</p>` : ''}</div></div>
${scope ? chipsHtml(scope) : ''}
<div class="toolbar"><div class="bar">${tabs}<span class="count" id="count" aria-live="polite">${n} services</span><button class="reset" id="reset" type="button" hidden>Clear filters</button></div></div>
${groups}
<p class="empty" id="empty" hidden>No service matches these filters. Clear a filter or search for something broader.</p>
</div></section>`;
}

/** A plain list of rows for pages that do not need filters (alternatives, filter pages). */
function rowsHtml(list, path, health) {
  return `<ul class="rows">${list.map((e) => row(e, path, health)).join('\n')}</ul>`;
}

// ------------------------------------------------------------------ facts
const ACCESS = { api: 'API', web: 'Web', app: 'App', cli: 'Terminal (CLI)', ide: 'Code editor', 'self-host': 'Self-hosted' };
const accessText = (e) => (e.access || []).map((a) => ACCESS[a] || a).join(', ');
function catchesFor(e) {
  const r = e.requires || {};
  const out = [];
  if (e.free_type === 'trial') out.push('This is a one-time credit or trial. When it runs out, you pay or stop.');
  if (e.free_type === 'credits') out.push('The free allowance is a credit balance that renews; heavy use drains it before the renewal date.');
  if (r.credit_card === true) out.push(`You have to add a credit card${r.other && /not charged|never charged|nothing charged/i.test(r.other) ? ', although the provider says it is not charged' : ''}.`);
  if (r.phone === true) out.push('Phone verification is required.');
  if (r.other && !(r.credit_card === true && /charged/i.test(r.other))) out.push(`${r.other.replace(/\.$/, '')}.`);
  if (e.commercial_use === false) out.push('The free plan is for non-commercial use only.');
  if (e.data_use) out.push(e.data_use);
  if (e.tos === 'caution' && !e.data_use) out.push('The terms are unclear or the provider may end free access without notice. Do not build anything critical on it.');
  if (e.regions?.not_available?.length) out.push(`Not available in: ${e.regions.not_available.join(', ')}.`);
  if (e.free_type !== 'open-source' && !e.limits) out.push(r.account === false ? 'The provider does not publish exact limits.' : 'The provider does not publish exact limits; your account page shows them.');
  if (e.notes && e.affiliation === 'none') out.push(e.notes);
  return out;
}

function usage(e) {
  if (e.category === 'llm-api' && e.api?.base_url) {
    const model = e.models?.[0] || 'MODEL_ID';
    const auth = e.api.keyless ? '' : ' \\\n  -H "Authorization: Bearer $API_KEY"';
    const curl = `curl ${e.api.base_url.replace(/\/+$/, '')}/chat/completions${auth} \\\n  -H "Content-Type: application/json" \\\n  -d '{"model": "${model}", "messages": [{"role": "user", "content": "Hello"}]}'`;
    return `<p>${e.api.openai_compatible ? 'The API follows the OpenAI format, so any OpenAI SDK works once you change the base URL.' : 'The API has its own format; see the provider docs.'}${e.api.keyless ? ' No API key is needed.' : ` Create a key at <a href="${esc(e.signup_url || e.url)}" rel="nofollow noopener">${esc(host(e.signup_url || e.url))}</a>.`}</p>
<pre tabindex="0"><code>${esc(curl)}</code></pre>
<p>${e.ninerouterx_id
    ? `<a href="https://github.com/yanstd888/9routerx">9RouterX</a> has ${esc(e.name)} built in as <code>${esc(e.ninerouterx_id)}</code>: add your key under Providers and requests fall back to other free providers when this one hits its limit.`
    : `To combine it with other free APIs behind one endpoint, import it into <a href="https://github.com/yanstd888/9routerx">9RouterX</a> from the <a href="${REPO_URL}/tree/main/dist/9routerx">free provider packs</a>.`}</p>`;
  }
  if (e.free_type === 'open-source' && e.open_source?.repo) {
    return `<p>Install it from the <a href="${esc(e.open_source.repo)}" rel="nofollow noopener">repository</a> and follow its setup guide. License: ${esc(e.open_source.license)}.</p>`;
  }
  return `<p>Start at <a href="${esc(e.signup_url || e.url)}" rel="nofollow noopener">${esc(host(e.signup_url || e.url))}</a>.${(e.access || []).length ? ` Available as: ${esc(accessText(e))}.` : ''}</p>`;
}

function serviceReceipt(e, health) {
  const r = e.requires || {};
  const st = displayStatus(e, health);
  const yn = (v) => (v === true ? 'Needed' : v === false ? 'No' : 'Not stated');
  const lines = [
    ['Free type', FREE_TYPE_SHORT[e.free_type]],
    e.free_type === 'open-source' ? ['License', e.open_source?.license || '?'] : ['Card', yn(r.credit_card)],
    e.free_type === 'open-source' ? null : ['Phone', yn(r.phone)],
    e.free_type === 'open-source' ? null : ['Commercial', e.commercial_use === true ? 'Yes' : e.commercial_use === false ? 'No' : 'Not stated'],
    e.api ? ['API', e.api.openai_compatible ? 'OpenAI-style' : 'Own format'] : null,
    e.ninerouterx_id ? ['9RouterX', 'Built in'] : null,
  ].filter(Boolean);
  const stamp = st === 'active' ? stampHtml('CHECKED', shortDate(e.last_verified).toUpperCase()) : '';
  return `<figure class="printer" style="margin:0"><div class="receipt">
<p class="store">${esc(e.name.toUpperCase())}</p>
<p class="sub">Free plan receipt</p>
<hr>
<table><caption class="visually-hidden">Free plan summary for ${esc(e.name)}</caption><tbody>
${lines.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td class="amt">${esc(v)}</td></tr>`).join('\n')}
</tbody></table>
${e.limits ? `<hr><p style="margin:0;max-width:none">${esc(e.limits)}</p>` : ''}
<hr>
<table><tbody><tr class="total"><th scope="row">PRICE</th><td class="amt">$0.00</td></tr></tbody></table>
<p class="note">${st === 'active' ? `Checked on ${esc(humanDate(e.last_verified))} against ${esc(host((e.evidence.find((x) => baseDomain(x.url) === baseDomain(e.url)) || e.evidence[0]).url))}.` : 'Not verified by a person yet. Check the source before you rely on it.'}</p>
${stamp}
</div></figure>`;
}

// ------------------------------------------------------------------ pages
export function renderSite({ categories, byCat, entries, health, graveyard, updated, og = true }) {
  FOOTER_CATS = categories.filter((c) => byCat.get(c.id)?.length);
  CAT_TITLES = Object.fromEntries(categories.map((c) => [c.id, c.title.en]));
  const files = [];
  const year = (updated || '2026').slice(0, 4);
  const total = entries.length;
  const verified = entries.filter((e) => displayStatus(e, health) === 'active');
  const checkedIso = (health.checked_at || updated || '').slice(0, 10);
  const sitemap = [];
  const ogFiles = [];
  const addOg = (name, fn) => {
    if (og) ogFiles.push([`public/og/${name}.png`, fn]);
    return `/og/${name}.png`;
  };

  // ---------------- home
  {
    const path = '/';
    const desc = `${total} free AI services, from LLM APIs and coding agents to image, video and audio tools and free GPUs. Each one shows what's free, the catch, the source, and the day we last checked it.`;
    const receiptRows = categories.filter((c) => byCat.get(c.id)?.length).map((c) => `<tr><th scope="row"><a href="${rel(path, `/c/${c.id}/`)}"><span class="qty">${byCat.get(c.id).length}</span> ${esc(c.title.en)}</a></th><td class="amt">$0.00</td></tr>`).join('\n');
    const sourced = entries.filter((e) => (e.evidence || []).length).length;
    const stamp = health.checked_at ? stampHtml('CHECKED', shortDate(checkedIso).toUpperCase()) : stampHtml('UPDATED', shortDate(updated).toUpperCase());
    const graveTeaser = graveyard.slice(0, 4);
    const nrxCount = (byCat.get('llm-api') || []).filter((e) => e.ninerouterx_id).length;
    const body = `<section class="wrap hero" aria-labelledby="hero-title">
<div>
<h1 id="hero-title">Every free AI, with receipts.</h1>
<p class="lead">${total} free AI services, from LLM APIs to GPU notebooks. Each one shows what's free, the catch, the source, and the day we last checked it.</p>
<form class="search" role="search" action="${rel(path, '/')}" method="get" onsubmit="return false">
<label class="visually-hidden" for="q">Search free AI services</label>
${ICON_SEARCH}
<input id="q" name="q" type="search" autocomplete="off" spellcheck="false" placeholder="Search, e.g. video or Llama">
<kbd aria-hidden="true">/</kbd>
</form>
${chipsHtml('')}
</div>
<figure class="printer" aria-label="Receipt: every category costs $0.00">
<div class="receipt">
<p class="store">AWESOME FREE AI</p>
<p class="sub">Receipt for ${esc(humanDate(checkedIso))}</p>
<hr>
<table><caption class="visually-hidden">Free AI services by category</caption><tbody>
${receiptRows}
</tbody></table>
<hr>
<table><tbody>
<tr><th scope="row">With a source</th><td class="amt">${sourced}/${total}</td></tr>
<tr><th scope="row">Verified by a person</th><td class="amt">${verified.length}/${total}</td></tr>
<tr class="total"><th scope="row">TOTAL</th><td class="amt">$0.00</td></tr>
</tbody></table>
<p class="note">Free on the date above. Limits change; every entry links its source.</p>
${stamp}
</div>
</figure>
</section>
${catalogHtml({ path, categories, byCat, health, heading: `Browse ${total} free AI services`, intro: 'Verified entries come first, then alphabetical. Nobody pays for a position.', total })}
<section class="section" aria-labelledby="how-title"><div class="wrap">
<h2 id="how-title">How every entry is checked</h2>
<ol class="steps">
<li><h3>We link the source</h3><p>Every number comes from the provider's own pricing or limits page, quoted and dated. If a provider publishes no number, the entry says so.</p></li>
<li><h3>A bot checks every day</h3><p>Each morning a bot opens every service and every keyless API. After three failures in a row the entry shows as down and a maintainer gets an issue.</p></li>
<li><h3>A person re-reads the terms</h3><p>Free plans change quietly. A maintainer re-reads the terms at least every 60 days; anything older shows as not verified.</p></li>
</ol>
<p style="margin-top:28px"><a class="textlink" href="${rel(path, '/methodology/')}">Read the full methodology</a></p>
</div></section>
<section class="section" aria-labelledby="nrx-title"><div class="wrap split">
<div><h2 id="nrx-title">Use the free APIs through one endpoint</h2></div>
<div><p>Free tiers run out. <a href="https://github.com/yanstd888/9routerx">9RouterX</a>, an open-source gateway built by the same team as this list, puts free LLM APIs behind one OpenAI-compatible endpoint and switches provider when one hits its limit. ${nrxCount} of the APIs here are built in; the rest import from a file.</p>
<pre tabindex="0"><code>npm install -g 9routerx &amp;&amp; 9routerx</code></pre>
<p class="muted small">Other open-source gateways are listed under <a href="${rel(path, '/c/gateways/')}">gateways and routers</a>.</p></div>
</div></section>
${graveTeaser.length ? `<section class="section" aria-labelledby="gone-title"><div class="wrap split">
<div><h2 id="gone-title">No longer free</h2><p class="muted">Services that used to be free. Kept here so nobody wastes an afternoon on them.</p></div>
<div><ul class="plain">${graveTeaser.map((g) => `<li><strong>${esc(g.name)}</strong>. ${esc(g.what)}${g.ended ? ` <span class="muted">(${esc(g.ended)})</span>` : ''}</li>`).join('')}</ul>
<p style="margin-top:18px"><a class="textlink" href="${rel(path, '/no-longer-free/')}">See the full list</a></p></div>
</div></section>` : ''}`;
    files.push(['public/index.html', layout({
      path, year, nav: 'browse', updated,
      title: 'Awesome Free AI: every free AI tool and API, with sources',
      description: desc,
      robots: robotsMeta(true),
      ogImage: addOg('home', () => ogHome()),
      ld: homeLd({ total, updated, description: desc }),
      body,
    })]);
    sitemap.push([path, updated]);
  }

  // ---------------- categories
  for (const c of categories) {
    const list = byCat.get(c.id);
    if (!list?.length) continue;
    const path = `/c/${c.id}/`;
    const ver = list.filter((e) => displayStatus(e, health) === 'active');
    const count = (fn) => list.filter(fn).length;
    const parts = [
      [count((e) => e.free_type === 'permanent'), 'renews daily or monthly', 'renew daily or monthly'],
      [count((e) => e.free_type === 'credits'), 'gives recurring credits', 'give recurring credits'],
      [count((e) => e.free_type === 'trial'), 'is a one-time trial', 'are one-time trials'],
      [count((e) => e.free_type === 'open-source'), 'is open source', 'are open source'],
    ].filter(([n]) => n).map(([n, one, many]) => [n, n === 1 ? one : many]);
    const mix = parts.map(([n, t]) => `${n} ${t}`);
    const mixText = mix.length > 1 ? `${mix.slice(0, -1).join(', ')} and ${mix.at(-1)}` : mix[0];
    const nocard = count((e) => e.requires?.credit_card === false || e.requires?.account === false);
    const lead = `We track ${list.length} ${c.noun}. Of these, ${mixText}. ${verifiedText(ver.length, list.length)}${nocard ? `, and ${nocard} ${nocard === 1 ? 'needs' : 'need'} no credit card` : ''}.`;
    const watch = [
      [count((e) => e.requires?.credit_card === true), 'asks for a credit card', 'ask for a credit card'],
      [count((e) => e.requires?.phone === true), 'needs phone verification', 'need phone verification'],
      [count((e) => e.commercial_use === false), 'is for non-commercial use only', 'are for non-commercial use only'],
      [count((e) => Boolean(e.data_use)), 'may use free-tier data for training or product improvement', 'may use free-tier data for training or product improvement'],
      [count((e) => e.tos === 'caution'), 'has unclear terms or may end free access without notice', 'have unclear terms or may end free access without notice'],
      [count((e) => e.free_type !== 'open-source' && !e.limits), 'does not publish exact limits', 'do not publish exact limits'],
    ].filter(([n]) => n).map(([n, one, many]) => [n, n === 1 ? one : many]);
    const indexable = ver.length >= 3;
    const others = categories.filter((x) => x.id !== c.id && byCat.get(x.id)?.length);
    const body = `<div class="wrap">
<nav class="crumbs" aria-label="Breadcrumb"><a href="${rel(path, '/')}">Home</a><span aria-hidden="true">/</span>${esc(c.title.en)}</nav>
<header class="page-head"><h1>${esc(c.h1)}</h1><p class="lead">${esc(lead)}</p><p class="muted">${esc(c.blurb.en)}</p></header>
</div>
${catalogHtml({ path, categories, byCat, health, scope: c.id, heading: `All ${list.length} ${c.noun}`, intro: 'Verified entries come first, then alphabetical.', total })}
${watch.length ? `<section class="section" aria-labelledby="watch-title"><div class="wrap split"><div><h2 id="watch-title">What to watch for</h2><p class="muted">Counted from the entries above.</p></div><div><ul class="plain">${watch.map(([n, t]) => `<li><strong class="num">${n}</strong> of ${list.length} ${esc(t)}.</li>`).join('')}</ul></div></div></section>` : ''}
<section class="section" aria-labelledby="more-title"><div class="wrap"><h2 id="more-title">Other categories</h2><ul class="catnav">${others.map((x) => `<li><a href="${rel(path, `/c/${x.id}/`)}">${esc(x.h1)}<span class="n">${byCat.get(x.id).length}</span></a></li>`).join('')}</ul></div></section>`;
    files.push([`public/c/${c.id}/index.html`, layout({
      path, year, updated,
      title: categoryTitle(c, list.length, year),
      description: lead.slice(0, 300),
      robots: robotsMeta(indexable),
      ogImage: addOg(`c-${c.id}`, () => ogCategory(c, list, { verifiedCount: ver.length })),
      ld: categoryLd(c, list, `${SITE_URL}${path}`),
      body,
    })]);
    if (indexable) sitemap.push([path, ver.map((e) => e.last_verified).sort().at(-1) || updated]);
  }

  // ---------------- services
  for (const c of categories) {
    const list = byCat.get(c.id) || [];
    for (const e of list) {
      const path = `/s/${e.id}/`;
      const st = displayStatus(e, health);
      const a = answerFor(e);
      const indexable = indexableEntry(e, health);
      const catches = catchesFor(e);
      const ownEvidence = (e.evidence || []).filter((x) => baseDomain(x.url) === baseDomain(e.url));
      const quoted = (e.evidence || []).filter((x) => x.quote);
      const alts = list.filter((x) => x.id !== e.id).slice(0, 6);
      const r = e.requires || {};
      const yn = (v) => (v === true ? 'Yes' : v === false ? 'No' : 'Not stated');
      const facts = [
        ['Type of free access', FREE_TYPE_SHORT[e.free_type]],
        e.free_type === 'open-source' ? null : ['Published limits', e.limits || 'Not published'],
        e.free_type === 'open-source' ? ['License', e.open_source?.license] : null,
        e.free_type === 'open-source' ? null : ['Account needed', yn(r.account)],
        e.free_type === 'open-source' ? null : ['Credit card needed', yn(r.credit_card)],
        e.free_type === 'open-source' ? null : ['Phone needed', yn(r.phone)],
        e.free_type === 'open-source' ? null : ['Commercial use on the free plan', yn(e.commercial_use)],
        e.api ? ['OpenAI-compatible API', e.api.openai_compatible ? 'Yes' : 'No'] : null,
        e.api?.base_url ? ['Base URL', `<code>${esc(e.api.base_url)}</code>`] : null,
        e.models?.length ? ['Free models', esc(e.models.join(', '))] : null,
        (e.access || []).length ? ['Where you use it', esc(accessText(e))] : null,
      ].filter(Boolean);
      const checkedLine = st === 'active'
        ? `<span class="ok">Checked ${esc(humanDate(e.last_verified))}</span><span>Source: <a href="${esc((ownEvidence[0] || e.evidence[0]).url)}" rel="nofollow noopener">${esc(host((ownEvidence[0] || e.evidence[0]).url))}</a></span>`
        : st === 'down'
          ? '<span class="down">Unreachable in the last three daily checks</span>'
          : '<span>Not verified by a person yet. Treat the details below as a lead and confirm them on the provider\'s site.</span>';
      const body = `<div class="wrap">
<nav class="crumbs" aria-label="Breadcrumb"><a href="${rel(path, '/')}">Home</a><span aria-hidden="true">/</span><a href="${rel(path, `/c/${c.id}/`)}">${esc(c.title.en)}</a><span aria-hidden="true">/</span>${esc(e.name)}</nav>
<header class="page-head">
<h1>Is ${esc(e.name)} free?</h1>
<p class="answer"><strong>${a.verdict}</strong> ${esc(a.rest)} ${esc(e.summary)}</p>
<p class="checked">${checkedLine}</p>
</header>
<div class="svc">
<article>
<h2>What you get</h2>
<dl class="facts">${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>
<h2>The catch</h2>
${catches.length ? `<ul class="catches">${catches.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p>No catch recorded beyond the limits above.</p>'}
<h2>Evidence</h2>
${quoted.map((x) => `<blockquote class="evidence"><p><mark>${esc(x.quote)}</mark></p><footer><a href="${esc(x.url)}" rel="nofollow noopener">${esc(host(x.url))}</a>${x.checked ? `, read on ${esc(humanDate(x.checked))}` : ''}</footer></blockquote>`).join('')}
<ul class="sources">${(e.evidence || []).filter((x) => !x.quote).map((x) => `<li><a href="${esc(x.url)}" rel="nofollow noopener">${esc(evidenceLabel(x))}</a>${x.checked ? `, read on ${esc(humanDate(x.checked))}` : ''}</li>`).join('')}</ul>
<h2>How to use it</h2>
${usage(e)}
${alts.length ? `<h2>Other ${esc(c.noun)}</h2>${rowsHtml(alts, path, health)}<p style="margin-top:14px"><a class="textlink" href="${rel(path, `/c/${c.id}/`)}">All ${list.length} ${esc(c.noun)}</a></p>` : ''}
<p class="report">Something changed? <a href="${REPO_URL}/issues/new?template=report-change.yml&amp;title=${encodeURIComponent(`[change] ${e.name}`)}">Report it</a> or <a href="${REPO_URL}/edit/main/data/${e.category}/${e.id}.yaml">edit this entry</a>.</p>
</article>
<aside aria-label="Free plan receipt">${serviceReceipt(e, health)}</aside>
</div>
</div>`;
      const pageUrl = `${SITE_URL}${path}`;
      files.push([`public/s/${e.id}/index.html`, layout({
        path, year, updated: e.last_verified || undefined,
        title: serviceTitle(e, year),
        description: serviceDescription(e),
        robots: robotsMeta(indexable),
        ogImage: addOg(`s-${e.id}`, () => ogService(e, { verified: st === 'active', checkedShort: shortDate(e.last_verified) })),
        ld: serviceLd(e, c, pageUrl, e.last_verified || updated),
        body,
      })]);
      if (indexable) sitemap.push([path, e.last_verified]);
    }
  }

  // ---------------- filter pages (real intents with their own subset of data)
  const filterPages = [
    {
      slug: 'no-credit-card',
      h1: 'Free AI with no credit card',
      title: (n) => `Free AI tools and APIs with no credit card: ${n} options (${year})`,
      test: (e) => e.free_type !== 'open-source' && (e.requires?.credit_card === false || e.requires?.account === false || e.api?.keyless),
      lead: (n) => `${n} hosted free AI services that you can use without adding a credit card. Open-source tools are left out because they never ask for one.`,
    },
    {
      slug: 'no-signup',
      h1: 'Free AI with no signup',
      title: (n) => `Free AI with no signup or API key: ${n} options (${year})`,
      test: (e) => e.free_type !== 'open-source' && (e.requires?.account === false || e.api?.keyless),
      lead: (n) => `${n} free AI services you can use without creating an account or an API key. Expect tight rate limits and weaker guarantees.`,
    },
    {
      slug: 'openai-compatible',
      h1: 'Free OpenAI-compatible APIs',
      title: (n) => `Free OpenAI-compatible APIs: ${n} providers with base URLs (${year})`,
      test: (e) => e.category === 'llm-api' && e.api?.openai_compatible,
      lead: (n) => `${n} LLM APIs with a free tier or credit that accept requests in the OpenAI format. Change the base URL and keep your code.`,
    },
  ];
  for (const fp of filterPages) {
    const path = `/${fp.slug}/`;
    const list = categories.flatMap((c) => (byCat.get(c.id) || []).filter(fp.test));
    const ver = list.filter((e) => displayStatus(e, health) === 'active');
    const indexable = ver.length >= 5;
    const body = `<div class="wrap">
<nav class="crumbs" aria-label="Breadcrumb"><a href="${rel(path, '/')}">Home</a><span aria-hidden="true">/</span>${esc(fp.h1)}</nav>
<header class="page-head"><h1>${esc(fp.h1)}</h1><p class="lead">${esc(fp.lead(list.length))}</p><p class="muted">${verifiedText(ver.length, list.length)}. Verified entries come first.</p></header>
${rowsHtml(list, path, health)}
<p style="margin:28px 0 clamp(56px,8vw,112px)"><a class="textlink" href="${rel(path, '/#catalog')}">Browse every free AI service</a></p>
</div>`;
    files.push([`public/${fp.slug}/index.html`, layout({
      path, year, updated,
      title: fp.title(list.length),
      description: fp.lead(list.length),
      robots: robotsMeta(indexable),
      ogImage: addOg(`f-${fp.slug}`, () => ogPage({ title: fp.h1, answer: fp.lead(list.length), categories, byCat })),
      ld: [breadcrumbLd([['Awesome Free AI', `${SITE_URL}/`], [fp.h1, `${SITE_URL}${path}`]])],
      body,
    })]);
    if (indexable) sitemap.push([path, ver.map((e) => e.last_verified).sort().at(-1)]);
  }

  // ---------------- methodology
  {
    const path = '/methodology/';
    const body = `<div class="wrap">
<nav class="crumbs" aria-label="Breadcrumb"><a href="${rel(path, '/')}">Home</a><span aria-hidden="true">/</span>How we check</nav>
<header class="page-head"><h1>How we check every entry</h1><p class="lead">Free AI offers change without notice. This page explains what we count as free, where every number comes from, and how an entry stays current.</p></header>
<div class="prose">
<h2>What counts as free</h2>
<table><tbody>
<tr><th scope="row">Renews</th><td>A free tier that resets daily or monthly with no end date.</td></tr>
<tr><th scope="row">Recurring credits</th><td>A credit balance that refills on a schedule and drains with use.</td></tr>
<tr><th scope="row">One-time credit</th><td>A signup credit or time-limited trial. Listed, and labelled clearly, because it is often the fastest way to try a paid model.</td></tr>
<tr><th scope="row">Open source</th><td>Software you can download and run yourself at no cost.</td></tr>
</tbody></table>
<h2>Where the numbers come from</h2>
<p>Every limit is copied from the provider's own pricing, limits or plan page, linked as evidence with the date we read it and, where possible, a short quote. If a provider publishes no number, the entry says "not published". We do not estimate.</p>
<h2>How an entry stays current</h2>
<ol>
<li>A bot opens every service and every keyless API endpoint each day. Three failures in a row mark the entry as down and open an issue for a maintainer.</li>
<li>For the most-used providers the bot also fingerprints the pricing page and opens an issue when it changes.</li>
<li>A maintainer re-reads the free terms at least every 60 days. An entry whose last check is older than that shows as not verified until someone checks it again.</li>
<li>When an offer ends, the entry moves to <a href="${rel(path, '/no-longer-free/')}">no longer free</a> with the date and a source.</li>
</ol>
<h2>What we do not list</h2>
<p>Resellers or "free proxies" for paid models without the model owner's permission, reverse-engineered web sessions, account sharing, anything that breaks a provider's terms, and "free" plans that require a payment to unlock. The full policy is in <a href="${REPO_URL}/blob/main/CURATION.md">CURATION.md</a>.</p>
<h2>Who maintains this</h2>
<p>The catalog is maintained by the AI Club Indonesia community and the team behind <a href="https://github.com/yanstd888/9routerx">9RouterX</a> and <a href="https://std.ai.id">SuperToken</a>. Their own entries are labelled "by the maintainers", follow every rule above and are sorted like any other entry. Nobody can pay for a position. Competing gateways are listed on equal terms.</p>
<h2>Corrections</h2>
<p>If something is wrong, <a href="${REPO_URL}/issues/new?template=report-change.yml">report a change</a> or edit the entry on GitHub. Corrections usually ship within a day.</p>
<h2>Data and license</h2>
<p>The data is public domain (CC0) and available as <a href="${SITE_URL}/free-ai.json">JSON</a>, <a href="${SITE_URL}/llms.txt">llms.txt</a> and an <a href="${SITE_URL}/changes.xml">Atom feed of changes</a>. The code is MIT. Snapshot: ${total} services, ${verified.length} verified by a person, updated ${esc(humanDate(updated))}.</p>
</div></div>`;
    files.push(['public/methodology/index.html', layout({
      path, year, nav: 'method', updated,
      title: 'How we check free AI offers: sources, daily checks and re-verification',
      description: 'What counts as free, where every number comes from, how a bot and a person keep each entry current, and what we refuse to list.',
      robots: robotsMeta(true),
      ogImage: addOg('methodology', () => ogPage({ title: 'How we check every entry', answer: 'Sources quoted and dated, a daily bot check, and a person re-reading the terms every 60 days.', categories, byCat })),
      ld: [{ '@context': 'https://schema.org', '@type': 'AboutPage', url: `${SITE_URL}${path}`, name: 'How we check every entry', isPartOf: { '@id': `${SITE_URL}/#site` }, dateModified: updated }],
      body,
    })]);
    sitemap.push([path, updated]);
  }

  // ---------------- changes (+ Atom)
  const events = [];
  for (const e of entries) {
    if (e.added) events.push({ date: e.added, kind: 'Added', e });
    if (e.last_verified && e.last_verified !== e.added) events.push({ date: e.last_verified, kind: 'Verified', e });
    if (e.status === 'changed' && e.status_since) events.push({ date: e.status_since, kind: 'Terms changed', e });
  }
  for (const g of graveyard) if (g.ended && /^\d{4}-\d{2}-\d{2}$/.test(g.ended)) events.push({ date: g.ended, kind: 'No longer free', g });
  const byDate = new Map();
  for (const ev of events.sort((a, b) => b.date.localeCompare(a.date))) {
    if (!byDate.has(ev.date)) byDate.set(ev.date, []);
    byDate.get(ev.date).push(ev);
  }
  const days = [...byDate.entries()].slice(0, 60);
  const dayHtml = (path) => days.map(([date, evs]) => {
    const added = evs.filter((x) => x.kind === 'Added');
    const rest = evs.filter((x) => x.kind !== 'Added');
    const items = [];
    if (added.length > 15) items.push(`<li><span class="kind">Added</span><span>${added.length} services, the initial catalog. <a href="${rel(path, '/#catalog')}">Browse them</a>.</span></li>`);
    else for (const x of added) items.push(`<li><span class="kind">Added</span><span><a href="${rel(path, `/s/${x.e.id}/`)}">${esc(x.e.name)}</a>: ${esc(x.e.summary)}</span></li>`);
    for (const x of rest) {
      if (x.g) items.push(`<li><span class="kind">${x.kind}</span><span>${esc(x.g.name)}: ${esc(x.g.what)}</span></li>`);
      else items.push(`<li><span class="kind">${x.kind}</span><span><a href="${rel(path, `/s/${x.e.id}/`)}">${esc(x.e.name)}</a>${x.e.limits ? `: ${esc(x.e.limits)}` : ''}</span></li>`);
    }
    return `<section class="day"><h2><time datetime="${date}">${esc(humanDate(date))}</time></h2><ul class="events">${items.join('')}</ul></section>`;
  }).join('\n');
  {
    const path = '/changes/';
    const body = `<div class="wrap">
<nav class="crumbs" aria-label="Breadcrumb"><a href="${rel(path, '/')}">Home</a><span aria-hidden="true">/</span>Changes</nav>
<header class="page-head"><h1>Changes</h1><p class="lead">New services, re-verified terms and offers that ended, newest first. Follow along with the <a href="${SITE_URL}/changes.xml">Atom feed</a> or the weekly digest on <a href="https://t.me/${ORG_INFO.telegram}">Telegram</a>.</p></header>
<div style="padding-bottom:clamp(56px,8vw,112px)">${dayHtml(path)}</div>
</div>`;
    files.push(['public/changes/index.html', layout({
      path, year, nav: 'changes', updated,
      title: 'Changes to free AI offers: added, re-verified and ended',
      description: 'A dated log of free AI services added to the catalog, re-verified, changed or no longer free.',
      robots: robotsMeta(true),
      ogImage: addOg('changes', () => ogPage({ title: 'Changes', answer: 'New free AI services, re-verified terms and offers that ended, newest first.', categories, byCat })),
      ld: [breadcrumbLd([['Awesome Free AI', `${SITE_URL}/`], ['Changes', `${SITE_URL}${path}`]])],
      body,
    })]);
    sitemap.push([path, days[0]?.[0] || updated]);
  }
  const atom = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
<title>Awesome Free AI: changes</title>
<link href="${SITE_URL}/changes.xml" rel="self"/>
<link href="${SITE_URL}/changes/"/>
<id>${SITE_URL}/changes/</id>
<updated>${(days[0]?.[0] || updated)}T00:00:00Z</updated>
<author><name>Awesome Free AI</name></author>
${days.slice(0, 30).map(([date, evs]) => `<entry>
<title>${esc(`${humanDate(date)}: ${evs.length} change${evs.length === 1 ? '' : 's'}`)}</title>
<id>${SITE_URL}/changes/#${date}</id>
<link href="${SITE_URL}/changes/"/>
<updated>${date}T00:00:00Z</updated>
<content type="text">${esc(evs.slice(0, 40).map((x) => (x.g ? `${x.kind}: ${x.g.name}` : `${x.kind}: ${x.e.name}`)).join('\n'))}</content>
</entry>`).join('\n')}
</feed>
`;
  files.push(['public/changes.xml', atom]);

  // ---------------- no longer free
  {
    const path = '/no-longer-free/';
    const body = `<div class="wrap">
<nav class="crumbs" aria-label="Breadcrumb"><a href="${rel(path, '/')}">Home</a><span aria-hidden="true">/</span>No longer free</nav>
<header class="page-head"><h1>No longer free</h1><p class="lead">AI services that used to have a free offer, when it ended and where that is documented.</p></header>
<div class="prose"><table><thead><tr><th scope="col">Service</th><th scope="col">What happened</th><th scope="col">When</th></tr></thead><tbody>
${graveyard.map((g) => `<tr><td><strong>${esc(g.name)}</strong></td><td>${esc(g.what)} <a href="${esc(g.source)}" rel="nofollow noopener">Source</a></td><td class="num">${esc(g.ended || 'Not dated')}</td></tr>`).join('\n')}
</tbody></table></div></div>`;
    files.push(['public/no-longer-free/index.html', layout({
      path, year, updated,
      title: 'AI tools that are no longer free (with dates and sources)',
      description: `Free AI offers that ended: ${graveyard.map((g) => g.name).slice(0, 5).join(', ')}, with dates and sources.`,
      robots: robotsMeta(graveyard.length >= 3),
      ogImage: addOg('no-longer-free', () => ogPage({ title: 'No longer free', answer: 'AI services that used to be free, when the offer ended, and the source.', categories, byCat })),
      ld: [breadcrumbLd([['Awesome Free AI', `${SITE_URL}/`], ['No longer free', `${SITE_URL}${path}`]])],
      body,
    })]);
    if (graveyard.length >= 3) sitemap.push([path, updated]);
  }

  // ---------------- 404
  files.push(['public/404.html', layout({
    path: '/404.html', year,
    title: 'Page not found: Awesome Free AI',
    description: 'This page does not exist.',
    robots: 'noindex',
    ogImage: '/og/home.png',
    body: `<div class="wrap notfound"><h1>This page is not here</h1><p class="lead">The service may have been renamed or removed. Search the catalog instead.</p><p><a class="textlink" href="${SITE_URL}/">Go to the catalog</a></p></div>`,
  })]);

  // ---------------- static files
  files.push(['public/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap.map(([p, lm]) => `  <url><loc>${SITE_URL}${p}</loc>${lm ? `<lastmod>${lm}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`]);
  files.push(['public/robots.txt', `# Every crawler is welcome, including AI search crawlers (OAI-SearchBot, ChatGPT-User,\n# Claude-SearchBot, PerplexityBot) and training crawlers. The data is CC0.\nUser-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`]);
  files.push(['public/.nojekyll', '']);
  const key = process.env.INDEXNOW_KEY;
  if (key && /^[a-zA-Z0-9-]{8,128}$/.test(key)) files.push([`public/${key}.txt`, key]);
  for (const [src, dest] of [['css/site.css', 'assets/css/site.css'], ['js/site.js', 'assets/js/site.js'], ['favicon.svg', 'assets/favicon.svg']]) {
    files.push([`public/${dest}`, readFileSync(join(ROOT, 'site', src), 'utf8')]);
  }
  for (const f of readdirSync(join(ROOT, 'site', 'fonts')).filter((f) => f.endsWith('.woff2') || f.endsWith('.txt'))) {
    files.push([`public/assets/fonts/${f}`, readFileSync(join(ROOT, 'site', 'fonts', f))]);
  }
  for (const [name, fn] of ogFiles) files.push([name, fn()]);
  return { files, sitemap };
}
