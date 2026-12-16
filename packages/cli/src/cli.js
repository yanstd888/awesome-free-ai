import { parseArgs } from 'node:util';
import {
  categoryCounts,
  entriesOf,
  filterEntries,
  findEntry,
  loadCatalog,
  matchesText,
  providerEntries,
} from './catalog.js';
import { format9Routerx, formatEnv, formatShow, formatTable } from './format.js';

const HELP = `awesome-free-ai

  awesome-free-ai search "video" [--cat llm-api] [--no-card] [--openai] [--verified] [--json]
  awesome-free-ai list --cat llm-api --no-card --openai --verified
  awesome-free-ai show groq
  awesome-free-ai providers --format env
  awesome-free-ai providers --format 9routerx > pack.9routerx.json
  awesome-free-ai mcp

  --refresh   ignore the 24 hour cache
  --json      machine-readable output
`;

const OPTIONS = {
  cat: { type: 'string' },
  'no-card': { type: 'boolean' },
  openai: { type: 'boolean' },
  verified: { type: 'boolean' },
  keyless: { type: 'boolean' },
  json: { type: 'boolean' },
  format: { type: 'string' },
  limit: { type: 'string' },
  refresh: { type: 'boolean' },
  help: { type: 'boolean' },
};

function filters(values) {
  return {
    category: values.cat,
    noCard: values['no-card'],
    openai: values.openai,
    keyless: values.keyless,
    verifiedOnly: values.verified,
  };
}

export async function runCli(argv, { catalog, now = Date.now() } = {}) {
  const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: OPTIONS });
  const command = positionals[0] ?? 'help';
  if (values.help || command === 'help') return HELP;
  if (command === 'mcp') {
    const { startMcp } = await import('./mcp.js');
    await startMcp(catalog ?? (await loadCatalog({ refresh: values.refresh })));
    return null;
  }

  const data = catalog ?? (await loadCatalog({ refresh: values.refresh, now }));
  const entries = entriesOf(data);
  const limit = values.limit ? Number(values.limit) : undefined;

  if (command === 'search' || command === 'list') {
    const query = command === 'search' ? positionals.slice(1).join(' ') : '';
    let result = filterEntries(entries, { ...filters(values), now }).filter((entry) => matchesText(entry, query));
    if (Number.isFinite(limit)) result = result.slice(0, limit);
    return values.json ? JSON.stringify(result, null, 2) : formatTable(result);
  }

  if (command === 'show') {
    const entry = findEntry(entries, positionals[1]);
    if (!entry) throw new Error(`not found: ${positionals[1] ?? '(missing id)'}`);
    return values.json ? JSON.stringify(entry, null, 2) : formatShow(entry);
  }

  if (command === 'providers') {
    const providers = providerEntries(entries, { noCard: values['no-card'], keyless: values.keyless });
    const format = values.format ?? 'env';
    if (format === 'env') return formatEnv(providers);
    if (format === '9routerx') return format9Routerx(providers);
    throw new Error(`unknown format: ${format} (use env or 9routerx)`);
  }

  if (command === 'categories') {
    return categoryCounts(data, entries)
      .map(([name, count]) => `${name}\t${count}`)
      .join('\n');
  }

  throw new Error(`unknown command: ${command}`);
}
