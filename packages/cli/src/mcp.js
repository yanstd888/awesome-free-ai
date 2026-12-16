import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  categoryCounts,
  entriesOf,
  filterEntries,
  findEntry,
  loadCatalog,
  matchesText,
  providerEntries,
} from './catalog.js';

const text = (value) => ({ content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] });
const brief = (entry) => ({
  id: entry.id,
  name: entry.name,
  summary: entry.summary,
  limits: entry.limits ?? null,
  status: entry.display_status ?? entry.status,
  page_url: entry.page_url ?? null,
});

export function buildServer(catalog) {
  const entries = entriesOf(catalog);
  const server = new McpServer({ name: 'awesome-free-ai', version: '0.1.0' });

  server.registerTool(
    'search_free_ai',
    {
      title: 'Search free AI services',
      description:
        'Search the awesome-free-ai catalog by text across names, summaries, categories and limits. Use for questions like "free API for image generation".',
      inputSchema: {
        query: z.string().describe('Text to search for'),
        category: z.string().optional().describe('Exact category, e.g. llm-api, image, coding'),
        no_card: z.boolean().optional().describe('Only services that explicitly need no credit card'),
        openai_compatible: z.boolean().optional().describe('Only OpenAI-compatible APIs'),
        verified_only: z.boolean().default(true).describe('Only active entries verified in the last 60 days'),
        limit: z.number().int().min(1).max(50).default(10),
      },
    },
    async ({ query, category, no_card, openai_compatible, verified_only, limit }) => {
      const rows = filterEntries(entries, {
        category,
        noCard: no_card,
        openai: openai_compatible,
        verifiedOnly: verified_only,
      })
        .filter((entry) => matchesText(entry, query))
        .slice(0, limit)
        .map(brief);
      return text(rows);
    },
  );

  server.registerTool(
    'get_free_ai_service',
    {
      title: 'Get one free AI service',
      description: 'Return every catalog field and evidence source for one service id.',
      inputSchema: { id: z.string().describe('Service id, e.g. groq') },
    },
    async ({ id }) => {
      const entry = findEntry(entries, id);
      if (!entry) return { ...text({ error: `not found: ${id}` }), isError: true };
      return text(entry);
    },
  );

  server.registerTool(
    'list_free_llm_providers',
    {
      title: 'List free LLM providers',
      description:
        'List active LLM API providers with an OpenAI-compatible base_url, ready for agent configuration.',
      inputSchema: {
        no_card: z.boolean().optional().describe('Only providers that explicitly need no credit card'),
        keyless: z.boolean().optional().describe('Only providers that work without an API key'),
      },
    },
    async ({ no_card, keyless }) => {
      const rows = providerEntries(entries, { noCard: no_card, keyless }).map((entry) => ({
        id: entry.id,
        name: entry.name,
        base_url: entry.api.base_url,
        limits: entry.limits ?? null,
        requires: entry.requires ?? null,
        url: entry.url,
        page_url: entry.page_url ?? null,
      }));
      return text(rows);
    },
  );

  server.registerTool(
    'list_categories',
    {
      title: 'List catalog categories',
      description: 'List every catalog category with the number of entries.',
      inputSchema: {},
    },
    async () => text(categoryCounts(catalog, entries).map(([name, count]) => ({ name, count }))),
  );

  server.registerResource(
    'catalog',
    'free-ai://catalog',
    {
      title: 'Free AI catalog',
      description: 'The complete awesome-free-ai catalog as JSON.',
      mimeType: 'application/json',
    },
    async (uri) => ({
      contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(catalog) }],
    }),
  );

  return server;
}

export async function startMcp(catalog) {
  const server = buildServer(catalog ?? (await loadCatalog()));
  await server.connect(new StdioServerTransport());
}
