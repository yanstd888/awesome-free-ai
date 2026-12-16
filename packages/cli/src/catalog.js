import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CATALOG_URL =
  process.env.AWESOME_FREE_AI_CATALOG_URL ??
  'https://raw.githubusercontent.com/yanstd888/awesome-free-ai/main/dist/free-ai.json';

export const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
export const VERIFIED_DAYS = 60;
const BUNDLED = fileURLToPath(new URL('../data/free-ai.json', import.meta.url));

export function cachePath() {
  return join(homedir(), '.cache', 'awesome-free-ai', 'free-ai.json');
}

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}

export async function loadCatalog({ refresh = false, fetchImpl = fetch, now = Date.now() } = {}) {
  const cache = cachePath();
  if (!refresh) {
    try {
      const info = await stat(cache);
      if (now - info.mtimeMs < CACHE_TTL_MS) return readJson(cache);
    } catch {}
  }
  try {
    const response = await fetchImpl(CATALOG_URL, {
      headers: { 'user-agent': 'awesome-free-ai-cli' },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    await mkdir(dirname(cache), { recursive: true });
    await writeFile(cache, JSON.stringify(data));
    return data;
  } catch (error) {
    for (const path of [cache, BUNDLED]) {
      try {
        return await readJson(path);
      } catch {}
    }
    throw new Error(`catalog unavailable: ${error.message}`);
  }
}

export function entriesOf(catalog) {
  return Array.isArray(catalog?.entries) ? catalog.entries : [];
}

export function isVerified(entry, now = Date.now()) {
  if (entry?.status !== 'active' || !entry.last_verified) return false;
  const checked = Date.parse(entry.last_verified);
  return Number.isFinite(checked) && now - checked <= VERIFIED_DAYS * 86400000;
}

export function matchesText(entry, query) {
  const needle = String(query ?? '').toLowerCase();
  if (!needle) return true;
  const i18n = Object.values(entry.summary_i18n ?? {});
  const haystack = [
    entry.id,
    entry.name,
    entry.summary,
    ...i18n,
    entry.category,
    entry.limits,
    entry.tos,
    entry.ninerouterx_id,
    ...(entry.access ?? []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return haystack.includes(needle);
}

export function filterEntries(
  entries,
  { category, noCard = false, openai = false, keyless = false, verifiedOnly = false, now = Date.now() } = {},
) {
  return entries.filter((entry) => {
    if (category && entry.category !== category) return false;
    if (noCard && entry.requires?.credit_card !== false) return false;
    if (openai && entry.api?.openai_compatible !== true) return false;
    if (keyless && entry.api?.keyless !== true) return false;
    if (verifiedOnly && !isVerified(entry, now)) return false;
    return true;
  });
}

export function findEntry(entries, id) {
  const needle = String(id ?? '').toLowerCase();
  return entries.find((entry) => entry.id?.toLowerCase() === needle || entry.name?.toLowerCase() === needle);
}

export function providerEntries(entries, { noCard = false, keyless = false } = {}) {
  return filterEntries(entries, { category: 'llm-api', noCard, keyless }).filter(
    (entry) => entry.status === 'active' && entry.api?.base_url,
  );
}

export function categoryCounts(catalog, entries = entriesOf(catalog)) {
  const counts = new Map();
  for (const entry of entries) counts.set(entry.category, (counts.get(entry.category) ?? 0) + 1);
  return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b));
}
