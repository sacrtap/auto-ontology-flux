# Implement — MCP API key in the connection URL

Order matters: the identity endpoint and the permission ceiling must exist before
the MCP verifier is pointed at it, and the page last.

## 1. `frontend/lib/mcp.ts`

Add `MCP_KEY_METADATA_KIND`, `MCP_KEY_PERMISSIONS`, `MCP_CLIENT_ID_CLAIM`,
`MCP_SCOPE_CLAIM`, `buildKeyedMcpUrl(endpoint, key)`. Reuse
`MCP_ENDPOINT_PATH`; no second URL derivation.

## 2. `frontend/auth/api-token.ts`

Return the token's `permissions` (parsed by the plugin), `keyId`, and `start`
alongside `id`/`role`. Update the header comment: a token may now carry a
ceiling.

## 3. `frontend/auth/oauth-token.ts`

Return `clientId` and `scope` from the UserInfo claims (the private claim names
from `lib/mcp.ts`), keeping the user re-read and ban check.

## 4. `frontend/auth/resolve-user.ts`

Add `ResolvedUser.permissions?`, `RequestPrincipal`, and
`resolvePrincipalFromHeaders(headers)`; keep `resolveUser()` behavior (session
first, then headers) by delegating. SSO bearer stays in the header path but is
not exposed through `resolvePrincipalFromHeaders` (MCP only accepts API keys and
OAuth tokens).

## 5. `frontend/auth/permissions.ts`

Add the ceiling check to `userCan`. Cover it in a new
`frontend/auth/permissions.test.ts`: admin+ceiling allows catalog read, denies
catalog edit, denies a resource absent from the ceiling, and a user without
`permissions` is unchanged.

## 6. `frontend/app/api/mcp/identity/route.ts` (new, public)

Use `resolvePrincipalFromHeaders(new Headers(req.headers))`; 401
`{error:'invalid_token'}` when null; otherwise the claim JSON from the design.
`Cache-Control: no-store`.

## 7. `frontend/app/api/mcp/key/route.ts` (new)

GET / POST / DELETE as in the design, with a shared `isMcpKey` guard for
`metadata.kind`. Map plugin errors with `apiTokenErrorResponse`.

## 8. `mcp/auto_ontology_mcp/auto_ontology_auth.py`

`IDENTITY_PATH = "/api/mcp/identity"`; keep `USERINFO_PATH` removed rather than
aliased (no dead constant). Update the module docstring: the identity endpoint
answers for both credential kinds.

## 9. `mcp/auto_ontology_mcp/key_path.py`, then `auto_ontology_auth.py`

Add `KeyPathMiddleware` + `MCP_PATH`/`WELL_KNOWN_MCP_PATH` constants. It mutates
the scope in place and does not override an existing `Authorization`.

Do **not** pass it to `mcp.run(middleware=...)`: that appends it after the
provider's `AuthenticationMiddleware`, and every keyed request stays 401.
`KeyedUrlAuthProvider.get_middleware()` prepends it to the provider's list
instead. `__main__.py` is unchanged except for its docstring.

## 10. `mcp/tests/test_key_path.py` (new)

Drive the middleware with a fake inner app: keyed path rewritten + header
injected, header preserved when already present, `/.well-known/.../mcp/<key>`
rewritten, `/mcp/` and `/mcp/<bad chars>` untouched, non-http scopes passed
through, and `scope["path"]` logged as `/mcp`. Another test asserts
`KeyPathMiddleware` precedes `AuthenticationMiddleware` in the provider's list.

## 11. Page, snippets, i18n

- `frontend/lib/mcpSnippets.ts`: take `{endpoint, token, mode}`; emit both
  methods for all four clients. Cursor/OpenCode JSON via `JSON.stringify`;
  Codex TOML table with `url` and, in header mode, `http_headers`.
- `frontend/app/settings/mcp/McpIntegrationView.tsx`: key card + method toggle +
  copy-disabled state when the plaintext is unknown; API calls through a small
  `mcpKeyApi` (GET/POST/DELETE).
- `frontend/i18n/messages/{en,zh-CN}/settings.ts`: replace the "No API Key
  Required" copy with the two-method explanation and add key-card strings.
- `frontend/app/settings/mcp/page.tsx` unchanged (endpoint + configured).

## 12. `docs/mcp.md`

Document `/mcp/<key>`, the identity endpoint, the permission ceiling, and that
OAuth remains for unkeyed URLs.

## 13. Checks

```bash
cd frontend
npx tsc --noEmit
npx eslint app/api/mcp lib/mcp.ts lib/mcpSnippets.ts app/settings/mcp auth
npx prettier --check <touched files>
npx vitest run lib/mcp.test.ts auth/permissions.test.ts i18n/messages/messages.test.ts

cd ..
pytest mcp/tests -q
```

Then rebuild and deploy:

```bash
podman build -t localhost/auto-ontology-frontend:local -f frontend/Dockerfile --build-arg PYTHON_API_URL=http://auto-ontology:3001 frontend
podman build -t localhost/auto-ontology-mcp:local -f mcp/Dockerfile mcp
cd deploy/podman && COMPOSE_FILE=docker-compose.yml:docker-compose.local.yml ./up.sh
```

## 14. Live proof

1. Sign in as admin, open `/settings/mcp`, generate a key, confirm the keyed URL
   and that all four snippets carry it.
2. `POST /mcp/<key>` with `initialize` → 200; `tools/list` → 9 tools.
3. `GET /api/terms` with the key → 200; `POST /api/terms` with the key → 403.
4. Regenerate; the first key on `/mcp` and `/api/terms` → 401.
5. `/mcp` with no header → 401 + `WWW-Authenticate` (OAuth untouched).
6. Reload the page: summary only, copy disabled, regenerate offered.

Report any step that cannot be run instead of asserting it.

## Rollback

Revert the two new routes, the auth/verifier changes, the middleware, the page
and snippet changes, and the catalogs. Existing API tokens are unaffected;
delete any minted MCP key from Settings before rolling back so no key outlives
the endpoint that could verify it.
