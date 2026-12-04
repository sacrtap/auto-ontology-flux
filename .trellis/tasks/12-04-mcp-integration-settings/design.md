# Design — MCP integration settings page

## Change boundary

Gap: Settings has no way to learn how to connect an agent harness, and the
"where do clients reach MCP" computation exists only inside `auth/auth.ts` as a
private function. That function is the source of truth for the token audience, so
a settings page that recomputed the URL would be a second convention that could
drift from the audience the server actually validates.

Smallest behavior change: publish that one derivation, render a static page that
uses it, and add one nav entry plus catalogs.

Lives in: a new pure helper module + one server page + one client view +
`SettingsNav` + settings catalogs. Not in a new API route: the value is a
deployment-time env string, already available to server components, and needs no
database read.

## Contracts

### `frontend/lib/mcp.ts` (new, server-safe, pure)

```ts
export const MCP_ENDPOINT_PATH = '/mcp';
export const DEFAULT_MCP_PUBLIC_URL = 'http://localhost:3003';

/** Public base origin for the MCP server, or null when it is not configured. */
export const readMcpPublicUrl = (): string | null

/** `{public origin}/mcp` — the URL clients dial and the token audience. */
export const readMcpEndpoint = (): string

/** True when the origin came from the default, not from config. */
export const isMcpPublicUrlConfigured = (): boolean
```

Reading `process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL`, trailing slashes stripped —
byte-identical to the current `mcpResource()` behavior, including the build-phase
placeholder (`https://mcp.invalid/mcp`) so `next build` does not produce a page
that differs from what a later runtime read gives.

`auth/auth.ts` delegates `mcpResource()` to it. Behavior preserved exactly: same
env var, same stripping, same build-phase fallback, same `http://localhost:3003/mcp`
default.

### Page

`app/settings/mcp/page.tsx` (server, `main` chrome copied from
`app/settings/import-export/page.tsx`) computes:

- `endpoint: string`
- `configured: boolean`

and renders `McpIntegrationView` (client, because the copy buttons and tabs are
interactive).

### Snippets — generated, never hand-written UI text

`buildMcpSnippets(endpoint: string)` in the view's module (pure, exported for the
edge-case check) returns `{ id, labelKey, fileLabelKey, code, language }[]` for:

| id | file / CLI | snippet |
|---|---|---|
| `cursor` | `~/.cursor/mcp.json` / `.cursor/mcp.json` | `{"mcpServers":{"auto-ontology":{"url":"<endpoint>"}}}` |
| `claudeCode` | `claude mcp add --transport http auto-ontology <endpoint>` | the command line |
| `opencode` | `opencode.json` | `{"$schema":"https://opencode.ai/config.json","mcp":{"servers":{"auto-ontology":{"type":"remote","url":"<endpoint>"}}}}` |
| `codex` | `~/.codex/config.toml` | `[mcp_servers.auto-ontology]\nurl = "<endpoint>"` |

JSON bodies are produced with `JSON.stringify` on a literal, so the endpoint is
escaped correctly instead of interpolated into a template with quotes. TOML is a
single quoted `url` line; the endpoint cannot contain a quote or newline (it is
a URL from env, which the MCP plugin already rejects when malformed).

No validation on this page: a `mcpPublicUrl` that is not an absolute `http(s)`
URL already fails `betterAuth`'s MCP plugin at request time ("MCP resource must
be an absolute URL"), so every route 500s before this page renders and an
"invalid" state here would be unreachable. Verified by running `next start`
with `not-a-url`.

### Client identifiers

Server name `auto-ontology` in every snippet: matches `SERVER_NAME` in
`mcp/auto_ontology_mcp/server.py` and the `auto-ontology` key used by
`docs/mcp.md`.

### No credentials available to copy

Deliberately no token field: `docs/mcp.md` and `mcp/auto_ontology_mcp/config.py`
are explicit that the MCP server holds no credentials and callers sign in through
Auto Ontology's OAuth. The page says this and points at the client's own sign-in
step (`/mcps`, "needs authentication" status, `codex mcp login`). Offering a
static token would be a feature the server does not support.

### Layout

```
MCP Integration                                     (title + description)
[ endpoint card: url + CopyButton ]
[ note: no API key / OAuth sign-in explanation ]
[ warning when unconfigured ]
[ tabs: Cursor | Claude Code | OpenCode | Codex ]
[ file label ...................... CopyButton ]
[ <pre> snippet </pre> ]
```

One client visible at a time (tab strip, same visual language as the rest of
Settings) so no snippet is squeezed; each tab keeps its own copy button.

## Compatibility / rollout

- Additive route and nav entry. No migration, no API change.
- `AUTO_ONTOLOGY_MCP_PUBLIC_URL` already injected by Helm (`mcpPublicUrl`) and
  read by `auth.ts`; Docker Compose dev path keeps `http://localhost:3003`.
- The page performs no network I/O, so an unreachable MCP server cannot make
  Settings slow.

## Explicitly not doing

- No server probe, no "connected" badge — would need a server-side call and a
  cross-origin OAuth handshake that a settings page cannot complete.
- No UI editing of the public URL.
- No change to the MCP package, the Helm chart, or `docs/mcp.md`.