// Shared loaders for awesome-free-ai. Every script reads data through here so
// the README, the JSON API, the site and the health check never disagree.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DATA = join(ROOT, 'data');
// Where the project lives. Change it with `node scripts/set-owner.mjs`, never by hand.
export const CONFIG = JSON.parse(readFileSync(join(ROOT, 'site.config.json'), 'utf8'));
export const OWNER = CONFIG.owner;
export const REPO = CONFIG.repo;
export const REPO_SLUG = `${OWNER}/${REPO}`;
export const REPO_URL = process.env.REPO_URL || `https://github.com/${REPO_SLUG}`;
export const SITE_URL = (process.env.SITE_URL || (CONFIG.custom_domain ? `https://${CONFIG.custom_domain}` : `https://${OWNER.toLowerCase()}.github.io/${REPO}`)).replace(/\/+$/, '');
export const RAW_URL = process.env.RAW_URL || `https://raw.githubusercontent.com/${REPO_SLUG}/${CONFIG.branch || 'main'}`;
export const ORG_INFO = CONFIG.organization;
// Language switcher order; add the matching README file in README_FILE.
export const LANGS = ['en', 'id', 'zh-CN', 'hi', 'pt-BR', 'ja', 'de', 'ru', 'fr', 'ko'];
export const README_FILE = {
  en: 'README.md',
  id: 'README.id.md',
  'zh-CN': 'README.zh-CN.md',
  hi: 'README.hi.md',
  'pt-BR': 'README.pt-BR.md',
  ja: 'README.ja.md',
  de: 'README.de.md',
  ru: 'README.ru.md',
  fr: 'README.fr.md',
  ko: 'README.ko.md',
};

// An entry whose human verification is older than this is shown as "not verified".
export const STALE_DAYS = 60;

export function readYaml(path) {
  return YAML.parse(readFileSync(path, 'utf8'));
}

export function loadCategories() {
  return readYaml(join(DATA, '_categories.yaml'));
}

export function loadMeta(name) {
  const p = join(DATA, `_${name}.yaml`);
  return existsSync(p) ? readYaml(p) || [] : [];
}

/** Every entry, with `_file` and `_folder` attached for validation. */
export function loadEntries() {
  const out = [];
  for (const folder of readdirSync(DATA)) {
    const dir = join(DATA, folder);
    if (folder.startsWith('_') || !statSync(dir).isDirectory()) continue;
    for (const file of readdirSync(dir)) {
      if (!file.endsWith('.yaml') || file.startsWith('_')) continue;
      const path = join(dir, file);
      const entry = readYaml(path);
      Object.defineProperty(entry, '_file', { value: basename(file, '.yaml'), enumerable: false });
      Object.defineProperty(entry, '_folder', { value: folder, enumerable: false });
      Object.defineProperty(entry, '_path', { value: path, enumerable: false });
      out.push(entry);
    }
  }
  return out;
}

/** Bot results written by check-health.mjs. Missing file = no checks yet. */
export function loadHealth() {
  const p = join(ROOT, 'status', 'health.json');
  if (!existsSync(p)) return { checked_at: null, results: {} };
  return JSON.parse(readFileSync(p, 'utf8'));
}

export function today() {
  return new Date().toISOString().slice(0, 10);
}

export function daysBetween(a, b) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
}

/**
 * The status a reader sees. Human status wins, except:
 *  - an active entry whose verification is older than STALE_DAYS shows as unverified;
 *  - the bot marks an entry "down" after 3 failed checks in a row.
 */
export function displayStatus(entry, health, now = today()) {
  const h = health?.results?.[entry.id];
  if (h && h.consecutive_failures >= 3) return 'down';
  if (entry.status === 'active' && entry.last_verified && daysBetween(entry.last_verified, now) > STALE_DAYS) return 'unverified';
  return entry.status;
}

export const STATUS_ICON = { active: '🟢', changed: '🟡', unverified: '⚪', down: '🔴', dead: '🔴' };

/** Sort: maintainers' own entries never get a head start; verified first, then by name. */
export function sortEntries(list, health) {
  const rank = { active: 0, changed: 1, unverified: 2, down: 3, dead: 4 };
  return [...list].sort((a, b) => {
    const ra = rank[displayStatus(a, health)] ?? 9;
    const rb = rank[displayStatus(b, health)] ?? 9;
    if (ra !== rb) return ra - rb;
    return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
  });
}

/** Entries that may appear in public outputs. Dead entries move to the graveyard. */
export function publicEntries(entries) {
  return entries.filter((e) => e.status !== 'dead');
}

export function host(url) {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/** Registrable domain, close enough for evidence matching: docs.groq.com → groq.com, inpherio.co.uk → inpherio.co.uk. */
export function baseDomain(url) {
  const h = host(url);
  const parts = h.split('.');
  if (parts.length <= 2) return h;
  const sld = parts.at(-2);
  const tld = parts.at(-1);
  const keep = tld.length === 2 && ['co', 'com', 'ac', 'gov', 'org', 'net', 'edu'].includes(sld) ? 3 : 2;
  return parts.slice(-keep).join('.');
}
