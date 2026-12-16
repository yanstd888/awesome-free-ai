# awesome-free-ai

Search the [Awesome Free AI](https://yanstd888.github.io/awesome-free-ai/) catalog from a terminal or an MCP client.

```bash
npx awesome-free-ai search "video"
npx awesome-free-ai list --cat llm-api --no-card --openai --verified
npx awesome-free-ai show groq
npx awesome-free-ai providers --format env
npx awesome-free-ai providers --format 9routerx > pack.9routerx.json
npx awesome-free-ai mcp
```

`--json` returns machine-readable output. `--refresh` ignores the 24 hour cache.

## MCP server

Add the stdio server to Claude Desktop, Cursor or another MCP client:

```json
{
  "mcpServers": {
    "awesome-free-ai": {
      "command": "npx",
      "args": ["-y", "awesome-free-ai", "mcp"]
    }
  }
}
```

Tools: `search_free_ai`, `get_free_ai_service`, `list_free_llm_providers`, `list_categories`. Resource: `free-ai://catalog`.

## Data

The CLI reads `dist/free-ai.json` from the catalog repository, caches it in `~/.cache/awesome-free-ai/free-ai.json` for 24 hours, and falls back to a bundled copy when offline. Set `AWESOME_FREE_AI_CATALOG_URL` to use another catalog URL.

Data: CC0-1.0. Code: MIT.
