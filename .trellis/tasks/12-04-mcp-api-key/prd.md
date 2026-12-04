# PRD — MCP API key in the connection URL

## Goal

An admin can mint, regenerate, and revoke a dedicated MCP API key on Settings >
MCP Integration, and connect an agent with a URL that carries the key
(`{mcpPublicUrl}/mcp/<key>`). OAuth stays available for clients that sign in
interactively.

## Background (measured)

- The MCP server (`mcp/auto_ontology_mcp`) authenticates every request through
  `AutoOntologyTokenVerifier`, which today asks
  `GET /api/auth/oauth2/userinfo` — an OAuth-only endpoint. An Auto Ontology API
  token therefore cannot connect.
- API tokens already exist (`frontend/auth/api-token.ts`, `/api/api-tokens`):
  `auto_ontology_` prefix, SHA-256 at rest, plaintext shown once, optional
  `permissions`/`metadata`, revocation via the same row.
- `verifyApiToken` resolves a token to `{id, role}` and ignores the token's
  stored `permissions`; `userCan()` authorizes only by role.
- The MCP client SDK sends `Authorization: Bearer` only; a key embedded in the
  path must be turned into that header before `RequireAuthMiddleware` runs.
- FastMCP's app-level `middleware=` list runs before the per-route
  `RequireAuthMiddleware`, and `scope["path"]` is mutable (uvicorn's access log
  reads the same dict), so the rewrite can live in the MCP server itself — one
  implementation for Compose, Helm, and `uv run auto-ontology-mcp`.
- Reachable API routes for the MCP tool surface need `catalog:read`,
  `chat:use`, and `connection:read` (verified route-by-route).

## Requirements

1. **Mint key**: `POST /api/mcp/key` creates one key for the caller with
   permissions `{catalog:[read], chat:[use], connection:[read]}` and metadata
   `{"kind":"mcp"}`; it revokes the caller's previous MCP keys first. The
   plaintext is returned exactly once.
2. **List / revoke**: `GET /api/mcp/key` returns the caller's current MCP key
   summary (`start`, created, last used) or null; `DELETE /api/mcp/key` revokes
   it. All three require a browser session, so a token can never mint or revoke.
3. **Key as permission ceiling**: a request authenticated with an API token is
   limited to the intersection of the owner's role and the token's stored
   permissions. Tokens without `permissions` keep today's behavior.
4. **URL carries the key**: `POST|GET|DELETE /mcp/<key>` is treated as `/mcp`
   with `Authorization: Bearer <key>` injected. A client-supplied Authorization
   header wins over the path. The key never reaches access logs (the logged path
   is the rewritten one). `/.well-known/oauth-protected-resource/mcp/<key>` is
   rewritten to the canonical metadata route.
5. **Identity endpoint**: public `GET /api/mcp/identity` accepts an API key or an
   OAuth access token and returns `sub`, the MCP client-id/scope claims, role,
   and permissions. 401 for an unknown credential, 5xx only for an outage.
6. **MCP server**: verifies tokens against `/api/mcp/identity` instead of
   UserInfo; forwards the same credential upstream unchanged.
7. **Page**: Settings > MCP Integration gains a key card (generate / regenerate
   with confirmation / revoke, one-time plaintext, `start`, created, last used)
   and each client snippet gains a URL-with-key form and an
   `Authorization: Bearer` form. All strings in `en` and `zh-CN`.
8. **OAuth unchanged**: `/mcp` without a key still answers 401 with the
   protected-resource metadata and completes the existing login flow.

## Non-goals

- Storing the plaintext key server-side or re-displaying it after creation.
- Moving the page out of Settings (confirmed: admin-only stays).
- Per-client keys or multiple concurrent MCP keys per user (one is enough; the
  page offers regenerate).
- Changes to the Helm chart or the Caddy routing table (the rewrite lives in the
  MCP server).
- Changing the SSO bearer path, which MCP does not use.

## Acceptance criteria

- Generating a key returns a token whose `start` matches, and every later
  `GET /api/mcp/key` returns the same summary without the plaintext.
- Regenerating revokes the previous key: the old key's next MCP call is 401 and
  a catalog request with it is 401.
- `curl` an MCP `initialize` against `…/mcp/<key>` returns 200; against
  `…/mcp/<revoked-key>` returns 401; against `…/mcp` without a header returns
  401 with `WWW-Authenticate`.
- With an MCP key, `GET /api/terms` is 200 and `POST /api/terms` is 403
  (permission ceiling), while the same user's browser session can still POST.
- A pre-existing personal API token (no `permissions`) keeps its full role
  access.
- `pnpm lint`, `pnpm lint:i18n`, `pnpm format:check`, `tsc --noEmit`, the
  affected vitest files, and `pytest mcp/tests` pass.
- The page works in a production build served by the running deployment.
