# PRD — MCP integration settings page

## Goal

Admins can see how to connect an agent harness to this deployment's MCP server,
and copy a ready-to-paste config for their client, from Settings.

## Background (current state)

- MCP server: `mcp/auto_ontology_mcp` (FastMCP, Streamable HTTP, default bind
  `0.0.0.0:3003`, endpoint path `/mcp`). It holds no credentials: callers sign in
  through Auto Ontology's own OAuth authorization server (`frontend/auth/auth.ts`,
  `mcp` plugin from `@better-auth/mcp`), so every client config is URL-only.
- The frontend already receives `AUTO_ONTOLOGY_MCP_PUBLIC_URL` (Helm
  `mcpPublicUrl`) and derives the token audience from it in
  `frontend/auth/auth.ts` (`mcpResource()`). That derivation is the single existing
  source of truth for "where clients reach this MCP server".
- Settings is an admin-only panel (`app/settings/layout.tsx`) with a manual nav
  list (`components/settings/SettingsNav.tsx`). i18n is required: every string
  lives in `i18n/messages/en/settings.ts` and `zh-CN/settings.ts`.

## Requirements

1. New Settings section **MCP Integration** at `/settings/mcp`, listed in the
   settings nav.
2. Page shows the deployment's MCP endpoint URL (`{AUTO_ONTOLOGY_MCP_PUBLIC_URL}/mcp`)
   with a one-click copy button.
3. Page states that no API key/token is needed — the client runs OAuth sign-in
   against Auto Ontology and every call runs as the signed-in person.
4. Copy-ready config for each of these clients, one block each:
   - Cursor / Claude Desktop (`mcp.json` → `mcpServers.<name>.url`)
   - Claude Code (`claude mcp add --transport http` command)
   - OpenCode (`opencode.json` → `mcp.servers.<name>.type: "remote"`)
   - Codex (`~/.codex/config.toml` → `[mcp_servers.<name>]` `url = …`)
5. Each block has its own copy button and names the file/CLI it belongs to.
6. If the deployment has not published an MCP public URL, the page still shows
   the computed default (`http://localhost:3003/mcp`) and warns that it is the
   default rather than a configured public address.
7. English + Simplified Chinese strings for all copy; no user-visible English
   outside the catalogs (`pnpm lint:i18n` must pass).

## Non-goals

- Probing/liveness checking the MCP server (no network call from the settings
  page; a hung MCP pod must not hang Settings).
- Editing the MCP URL from the UI (source is the deployment's env/Helm value).
- Managing MCP OAuth clients/grants, API tokens, or per-user permissions.
- Showing the curated tool list; `docs/mcp.md` owns that.

## Acceptance criteria

- `/settings/mcp` renders for an admin; nav shows the entry and marks it active.
- Endpoint text equals `AUTO_ONTOLOGY_MCP_PUBLIC_URL` + `/mcp` (trailing slashes
  stripped), matching what `auth.ts` binds tokens to; with the variable unset it
  renders `http://localhost:3003/mcp` plus the "default, not configured" warning.
- Copy buttons place the exact snippet on the clipboard (existing
  `common/Button/CopyButton`).
- The Cursor snippet is valid JSON and its `url` is the shown endpoint; the
  Codex snippet is a TOML table whose `url` is the shown endpoint.
- `pnpm lint`, `pnpm lint:i18n`, `pnpm format:check`, and `tsc --noEmit` pass in
  `frontend/`.
