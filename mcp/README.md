# MCP server

A dependency-free [MCP](https://modelcontextprotocol.io) server over stdio. It answers from the
same `data/projects.json` and `bench/results/results.json` that the site and the JSON API serve.
Read-only; needs Node 22 and a checkout of this repository.

```sh
claude mcp add nette-benchmark -- node "$PWD/mcp/server.mjs"
```

| Tool | Arguments | Returns |
| --- | --- | --- |
| `list_categories` | none | categories with their project counts |
| `list_projects` | `category` (optional) | projects, all or in one category |
| `get_project` | `repo` | one project |
| `get_results` | none | the committed benchmark results |

Test: `node --test tests/mcp.test.mjs`.
