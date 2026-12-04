# Design — MCP API key in the connection URL

## Layer map

```
Settings > MCP Integration (admin page, client view)
   │ POST /api/mcp/key  (session only)
   ▼
frontend/app/api/mcp/key/route.ts
   │ auth.api.createApiKey({ userId, permissions, metadata })   [server-side]
   ▼
frontend/lib/mcp.ts            MCP_KEY_PERMISSIONS, MCP_KEY_METADATA_KIND,
                               MCP_CLIENT_ID_CLAIM, MCP_SCOPE_CLAIM
   │
   ├── frontend/auth/api-token.ts      verifyApiToken → permissions + key id
   ├── frontend/auth/resolve-user.ts   resolvePrincipalFromHeaders
   │        └── app/api/mcp/identity/route.ts   (public, both credentials)
   │
   ▼
mcp/auto_ontology_mcp/key_path.py            KeyPathMiddleware (/mcp/<key> → /mcp + Bearer)
mcp/auto_ontology_mcp/auto_ontology_auth.py  IDENTITY_PATH = /api/mcp/identity,
                                             KeyedUrlAuthProvider puts the rewrite first
```

## Why the rewrite lives in the MCP server, not Caddy

Compose routes `/mcp*` through Caddy, but Helm does not deploy the MCP server at
all — operators point `mcpPublicUrl` at their own deployment, often the FastMCP
port directly. A Caddy-only rewrite would make the keyed URL a Compose-only
feature and a silent 404 everywhere else. An ASGI middleware in the MCP server
is one implementation that works for every deployment, and it is testable with
pytest.

FastMCP mounts `RequireAuthMiddleware` as the **route endpoint**, but the bearer
is resolved into `scope["user"]` earlier, by the provider's own
`AuthenticationMiddleware`. Middleware passed to `mcp.run(middleware=...)` is
appended after that resolution, which answers every keyed request 401 — measured,
not assumed. `KeyedUrlAuthProvider.get_middleware()` therefore prepends the
rewrite to the provider's list, so the header exists before the resolver looks.
A test pins that ordering.

## Contracts

### `frontend/lib/mcp.ts`

```ts
export const MCP_KEY_METADATA_KIND = 'mcp';
export const MCP_KEY_PERMISSIONS = {
  catalog: ['read'],
  chat: ['use'],
  connection: ['read'],
} as const;
export const MCP_CLIENT_ID_CLAIM = 'urn:auto-ontology:oauth:client_id';
export const MCP_SCOPE_CLAIM = 'urn:auto-ontology:oauth:scope';

/** `{endpoint}/{key}`; without a key, the endpoint itself (OAuth). */
export const buildKeyedMcpUrl = (endpoint: string, key: string | null): string
```

`buildKeyedMcpUrl` is the single place the keyed URL shape is produced, shared by
the page and the snippets so the copy cannot drift from the rewrite rule.

### `frontend/auth/api-token.ts`

```ts
export type TokenPermissions = Record<string, string[]>;
export type ApiTokenPrincipal = {
  id: string;
  role: string | null;
  /** Ceiling stored on the token; null when the token has none. */
  permissions: TokenPermissions | null;
  keyId: string;
  /** First characters of the token, for display only. */
  start: string | null;
};
export async function verifyApiToken(headers: Headers): Promise<ApiTokenPrincipal | null>
```

The plugin already returns `permissions` parsed and `id`; no extra query.

### `frontend/auth/resolve-user.ts`

```ts
export type ResolvedUser = {
  id: string;
  role: string | null;
  /** Present only for machine credentials: a ceiling on top of the role. */
  permissions?: TokenPermissions;
};

export type RequestPrincipal = {
  user: ResolvedUser;
  /** FastMCP session attribution; `api-key:<keyId>` or the OAuth client id. */
  clientId: string;
  scope: string;
};

export async function resolvePrincipalFromHeaders(headers: Headers): Promise<RequestPrincipal | null>
export async function resolveUser(): Promise<ResolvedUser | null>
```

`resolveUser()` = session cookie first, then `resolvePrincipalFromHeaders`.
Credential dispatch stays in one place; `verifyOAuthToken` gains the client id
and scope it already receives from UserInfo.

### `frontend/auth/permissions.ts`

`userCan` = role authorize AND (no `permissions` on the user OR every requested
resource/action is listed on the token). This is the ceiling that stops a leaked
MCP key from reaching write routes (no `conversation:write`, no `catalog:edit`).

### `GET /api/mcp/identity` (public)

Returns, for a valid API key or OAuth token:

```json
{ "sub": "…", "urn:auto-ontology:oauth:client_id": "api-key:…",
  "urn:auto-ontology:oauth:scope": "api-key", "role": "admin", "permissions": {…} }
```

401 with `{error:"invalid_token"}` otherwise. `Cache-Control: no-store`. It never
accepts a session cookie: it exists to answer "is this machine credential
valid", and a cookie offers no bearer to forward.

### `mcp/auto_ontology_mcp/key_path.py`

```python
KEY_PATH_RE = re.compile(r"^/mcp/(?P<key>[A-Za-z0-9_]+)$")
WELL_KNOWN_KEY_PREFIX = "/.well-known/oauth-protected-resource/mcp/"

class KeyPathMiddleware:
    async def __call__(self, scope, receive, send):
        if scope["type"] == "http":
            path = scope.get("path", "")
            match = KEY_PATH_RE.match(path)
            if match:
                self._rewrite(scope, "/mcp", "Bearer " + match.group("key"))
            elif path.startswith(WELL_KNOWN_KEY_PREFIX):
                self._rewrite(scope, "/.well-known/oauth-protected-resource/mcp", None)
        await self.app(scope, receive, send)
```

`_rewrite` mutates `scope["path"]` and `scope["raw_path"]` **in place** (uvicorn
holds the same dict, so the access log shows `/mcp`, never the key) and replaces
`Authorization` only when the caller did not supply one — an explicit header is
the newer credential and wins, matching what the proxy experiment showed.

An empty key (`/mcp/`) does not match the regex, so it stays a 404 rather than
becoming an unauthenticated `/mcp` request.

`KeyedUrlAuthProvider` (in `auto_ontology_auth.py`) returns
`[Middleware(KeyPathMiddleware), *super().get_middleware()]`.

The key charset matches what the plugin mints (`[A-Za-z0-9_]` plus the
`auto_ontology_` prefix), so a valid key can never need escaping.

### `mcp/auto_ontology_mcp/auto_ontology_auth.py`

`USERINFO_PATH` → `IDENTITY_PATH = "/api/mcp/identity"`. The verifier keeps the
same claim parsing: the identity route emits the claims it reads. API keys report
`client_id = "api-key:<keyId>"` and scope `api-key`, so FastMCP attributes the
session without knowing which credential kind it was.

### `/api/mcp/key` route

- `GET`: list the caller's keys with `auth.api.listApiKeys({headers})`, keep the
  enabled one whose `metadata.kind === 'mcp'`, return `{key: summary | null}`.
- `POST`: revoke existing MCP keys, then
  `auth.api.createApiKey({ body: { userId, name, permissions, metadata } })`
  **without** headers (the plugin only accepts `permissions` for server-side
  calls). Returns `201 {key: summary, token}`.
- `DELETE`: revoke every MCP key of the caller; returns `{revoked: n}`.
- All three: `withPermission({apiToken:['manage']})` + `requireSessionCaller()`,
  so neither a routine token nor a leaked MCP key can mint its successor.

Regeneration deletes before creating: the window with no valid key is brief and
a deletion failure surfaces as an error instead of leaving an old key alive
beside the new one.

### Page

`McpIntegrationView` keeps the endpoint card and adds:

- key card: loading / none / active (`start`, created, last used; generate,
  regenerate with confirm, revoke) / one-time token callout with the keyed URL.
- method toggle: **URL key** (`…/mcp/<key>`) or **Authorization header**.
- snippets rebuilt for both methods; when the plaintext is no longer known the
  snippet carries `<MCP_KEY>` and the copy button is disabled with an
  explanation, because a copied config with a placeholder would only fail later.

## Failure surface

| situation | behavior |
|---|---|
| no key, URL `/mcp` | 401 + `WWW-Authenticate`, OAuth login as today |
| key in URL, no header | rewritten, verified as API key |
| key in URL + stale header | header wins (401 if it is invalid) |
| revoked key | 401 from identity; client must re-add |
| key used on a write route | 403 from the permission ceiling |
| identity upstream down | 5xx from MCP; "not signed in" is never claimed |
| old personal token, no permissions | full role as before |

## Verification

- `pytest mcp/tests` (auth path, middleware rewrite, charset, log-safe path).
- `vitest run lib/mcp.test.ts i18n/messages/messages.test.ts` plus the new
  snippet cases; `tsc --noEmit`, `eslint`, `prettier --check`.
- Rebuild `localhost/auto-ontology-frontend:local` and
  `localhost/auto-ontology-mcp:local`, redeploy with `deploy/podman/up.sh`, then
  drive the live page in a browser and probe `/mcp/<key>` with `curl`.
