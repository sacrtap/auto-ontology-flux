# Validate `AUTO_ONTOLOGY_MCP_PUBLIC_URL` at deploy and boot

## Goal

A malformed MCP public origin must be caught where it is cheap — at `helm
template` time and, failing that, at frontend boot with a message that names the
variable — instead of becoming a deployment-wide 500.

## Background (measured)

`better-auth`'s MCP plugin parses `resource` (the token audience) on every
request and throws `TypeError: MCP resource must be an absolute URL` when it is
not absolute. Because `frontend/auth/auth.ts` is imported by `proxy.ts`, that
throw takes down **every** route, `GET /api/health` included, so the Helm
readiness probe never passes and the frontend pod never becomes Ready.

Reproduced on a production build (`next start`) with
`AUTO_ONTOLOGY_MCP_PUBLIC_URL=not-a-url` and with `mcp.example.com`:

| route | status |
|---|---|
| `/login` | 500 |
| `/api/health` | 500 |
| `/settings/mcp` | 307 → then 500 after the redirect |
| `/api/auth/mcp/.well-known/oauth-authorization-server` | 500 |

Nothing validates the value today:

- `helm/auto-ontology/templates/frontend.yaml` passes `mcpPublicUrl` straight
  into the env, inside `{{- if .Values.mcpPublicUrl }}`.
- The chart has no `values.schema.json` and no `required`/`regexMatch` guard.
- `frontend/lib/mcp.ts` strips trailing slashes and returns whatever is left.
- `mcp/auto_ontology_mcp/config.py` does the same on the Python side.

The page shipped by `12-04-mcp-integration-settings` deliberately keeps no
"invalid address" branch: that branch could never render while the app 500s
first. This task removes the cause instead.

## Requirements

1. **Helm**: `helm template` / `helm install` fails with an actionable message
   when `mcpPublicUrl` is set to anything that is not an absolute `http(s)` URL.
   An empty `mcpPublicUrl` still means "unset" (the frontend keeps its local
   default) and must not fail.
2. **Frontend**: a configured-but-unusable `AUTO_ONTOLOGY_MCP_PUBLIC_URL` throws
   once, from the single reader in `frontend/lib/mcp.ts`, with a message that
   names the variable (and the Helm value) and shows the offending string. Every
   route 500s as today, but the server log says what to fix.
3. **Normalisation**: surrounding whitespace is trimmed before the value is
   validated and before trailing slashes are stripped, matching the Python
   reader (`os.environ[...].strip()`). A whitespace-only value counts as unset.
4. No silent fallback: never substitute the default origin for a bad configured
   one. Tokens would then be audience-bound to an address clients never dial.
5. The MCP settings page keeps its current behaviour (configured endpoint, or
   default plus warning) and gains no new state.

## Non-goals

- Validating `mcpPublicUrl` inside the Python MCP server (`config.py`); its
  `public_url` feeds its own metadata, not the frontend's routes, and changing it
  is a separate surface.
- Reaching the MCP server from the frontend to prove the value is right
  (the settings page performs no network I/O on purpose).
- Editing `mcpPublicUrl` from the UI.
- The `CopyButton` accessible-name issue noted in the previous task.

## Acceptance criteria

- `helm template t helm/auto-ontology --set mcpPublicUrl=mcp.example.com`
  exits non-zero and the message contains `mcpPublicUrl` and the value.
- The same command with `--set mcpPublicUrl=http://localhost:3003` (the default)
  or `https://mcp.example.com` renders the
  `- name: AUTO_ONTOLOGY_MCP_PUBLIC_URL` env entry with that value.
- `--set mcpPublicUrl=` renders no `AUTO_ONTOLOGY_MCP_PUBLIC_URL` entry.
- `readMcpEndpoint()` throws for `mcp.example.com`, `ftp://mcp.example.com` and
  `://nope`, and the thrown message contains `AUTO_ONTOLOGY_MCP_PUBLIC_URL` and
  the offending value.
- `readMcpEndpoint()` returns `{url: 'https://mcp.example.com/mcp', configured: true}`
  for `' https://mcp.example.com/ '` and `{url: 'http://localhost:3003/mcp',
  configured: false}` for unset and for `'   '`.
- `next start` with `AUTO_ONTOLOGY_MCP_PUBLIC_URL=not-a-url` logs the actionable
  message (not `MCP resource must be an absolute URL`).
- `tsc --noEmit`, `eslint`, `prettier --check` on touched files, `vitest` for
  `lib/mcp.test.ts`, and `next build` pass.
