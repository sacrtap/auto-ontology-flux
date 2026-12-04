# Implement — MCP integration settings page

## Files

1. `frontend/lib/mcp.ts` (new)
   - `MCP_ENDPOINT_PATH`, `DEFAULT_MCP_PUBLIC_URL`, `MCP_SERVER_NAME = 'auto-ontology'`
   - `readMcpPublicUrl()`, `isMcpPublicUrlConfigured()`, `readMcpEndpoint()`
   - `isAbsoluteHttpUrl(value)` — absolute `http:`/`https:` check via `URL`
   - Pure, no `'use client'`, safe from server components.
2. `frontend/auth/auth.ts`
   - `mcpResource()` returns `readMcpEndpoint()`; the build-phase placeholder
     moves into `lib/mcp.ts`. No other change.
3. `frontend/app/settings/mcp/page.tsx` (new, server)
   - `generateMetadata` → `Settings.meta.mcpTitle`
   - computes `endpoint` + `configured`, renders `McpIntegrationView`
4. `frontend/app/settings/mcp/McpIntegrationView.tsx` (new, client)
   - endpoint card + `CopyButton`
   - unconfigured warning
   - tab strip (Cursor, Claude Code, OpenCode, Codex), each with file label,
     `<pre>` snippet, `CopyButton`
   - `buildMcpSnippets(endpoint)` exported pure helper
5. `frontend/lib/mcp.test.ts` (new)
   - endpoint appears verbatim in every snippet
   - Cursor/OpenCode snippets parse as JSON with the expected path
   - Codex snippet is a TOML table with a single `url` line
   - trailing-slash origin never produces `//mcp`
6. `frontend/components/settings/SettingsNav.tsx`
   - `mcpIntegration` label key + nav item after `agentSettings`
7. `frontend/i18n/messages/en/settings.ts`, `zh-CN/settings.ts`
   - `nav.mcpIntegration`, `meta.mcpTitle`, `mcp: { … }` namespace
8. `.trellis/spec/frontend/…` — only if a new convention appears; see step 6.

## Order

1. `lib/mcp.ts` + `auth.ts` delegation; `npx tsc --noEmit` clean.
2. View + page + nav; run `pnpm format` on touched files.
3. Catalogs (en first, then zh-CN with the same keys/placeholders).
4. `snippets.test.ts`.
5. Checks:
   - `cd frontend && npx tsc --noEmit`
   - `cd frontend && pnpm lint`
   - `cd frontend && pnpm lint:i18n`
   - `cd frontend && npx prettier --check` on touched files
   - `cd frontend && npx vitest run app/settings/mcp/snippets.test.ts i18n/messages/messages.test.ts auth` — the new snippet test, the catalog parity test, and any auth test
6. UI proof: `pnpm dev` is not required for acceptance of a static render, but
   the page must be loaded once (browser or `curl` of the built route) and the
   copy button exercised. If a dev server cannot be reached in this
   environment, report the limit explicitly instead of claiming visual proof.

## Review gates

- Before step 1: no second URL derivation may exist — grep for
  `AUTO_ONTOLOGY_MCP_PUBLIC_URL` must show exactly one reader (`lib/mcp.ts`).
- Before step 5: nav entry visible in both locales; `pnpm lint:i18n` enforces it.

## Rollback

Delete the new route directory + `lib/mcp.ts` and revert `auth.ts`/nav/catalogs.
No data, no migration, no config.
