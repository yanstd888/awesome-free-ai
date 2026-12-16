import assert from 'node:assert/strict';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { runCli } from '../src/cli.js';
import { filterEntries, isVerified, matchesText } from '../src/catalog.js';
import { format9Routerx, formatEnv } from '../src/format.js';
import { buildServer } from '../src/mcp.js';

const NOW = Date.parse('2026-12-16T12:00:00Z');
const entries = [
  {
    id: 'groq',
    name: 'Groq',
    category: 'llm-api',
    summary: 'Fast free LLM API',
    free_type: 'permanent',
    limits: '30 RPM',
    access: ['api'],
    requires: { account: true, credit_card: false, phone: null },
    api: { openai_compatible: true, base_url: 'https://api.groq.com/openai/v1', keyless: false },
    status: 'active',
    last_verified: '2026-12-16',
    page_url: 'https://example.test/s/groq/',
  },
  {
    id: 'video-free',
    name: 'Video Free',
    category: 'video',
    summary: 'Free video generator',
    free_type: 'trial',
    limits: null,
    access: ['web'],
    requires: { account: true, credit_card: true, phone: null },
    status: 'active',
    last_verified: '2026-12-16',
  },
  {
    id: 'stale-api',
    name: 'Stale API',
    category: 'llm-api',
    summary: 'Old free API',
    free_type: 'permanent',
    limits: null,
    access: ['api'],
    requires: { account: true, credit_card: null, phone: null },
    api: { openai_compatible: true, base_url: 'https://stale.test/v1', keyless: true },
    status: 'active',
    last_verified: '2025-01-01',
  },
];
const catalog = { entries };

test('text search and filters narrow the catalog', () => {
  assert.equal(entries.filter((entry) => matchesText(entry, 'video')).length, 1);
  assert.deepEqual(
    filterEntries(entries, { noCard: true, openai: true, verifiedOnly: true, now: NOW }).map((entry) => entry.id),
    ['groq'],
  );
  assert.equal(isVerified(entries[2], NOW), false);
});

test('providers formats env and 9routerx packs', () => {
  assert.equal(formatEnv([entries[0]]), 'GROQ_BASE_URL=https://api.groq.com/openai/v1');
  const pack = JSON.parse(format9Routerx([entries[0]]));
  assert.equal(pack.links[0].prefix, 'groq');
  assert.equal(pack.links[0].url, 'https://api.groq.com/openai/v1');
});

test('CLI returns filtered JSON and full details', async () => {
  const rows = JSON.parse(await runCli(['search', 'API', '--no-card', '--openai', '--json'], { catalog, now: NOW }));
  assert.deepEqual(rows.map((entry) => entry.id), ['groq']);
  const detail = await runCli(['show', 'groq'], { catalog, now: NOW });
  assert.match(detail, /base_url=https:\/\/api\.groq\.com\/openai\/v1/);
});

test('MCP server exposes tools and answers a search', async () => {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = buildServer(catalog);
  const client = new Client({ name: 'test', version: '1.0.0' });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  try {
    const tools = await client.listTools();
    assert.deepEqual(
      tools.tools.map((tool) => tool.name).sort(),
      ['get_free_ai_service', 'list_categories', 'list_free_llm_providers', 'search_free_ai'],
    );
    const result = await client.callTool({ name: 'search_free_ai', arguments: { query: 'LLM' } });
    const rows = JSON.parse(result.content[0].text);
    assert.deepEqual(rows.map((entry) => entry.id), ['groq']);
    const missing = await client.callTool({ name: 'get_free_ai_service', arguments: { id: 'nope' } });
    assert.equal(missing.isError, true);
  } finally {
    await client.close();
    await server.close();
  }
});
