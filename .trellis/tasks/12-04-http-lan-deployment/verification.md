# Plain-HTTP LAN deployment — verification

All commands run on the deployment host (`192.168.20.7`), against the rootless
Podman stack in `deploy/podman/`.

## Patches

```
$ grep -c 'MCP resource URL must use HTTPS' <image>/.next/server/**   # 0
$ grep -rl 'MCP resource URL must be an absolute http(s) URL' <image>/.next/server
.next/server/chunks/[root-of-the-server]__0-ifbe7im9hck._.js
.next/server/chunks/[root-of-the-server]__1ifepjak02zed._.js
.next/server/chunks/[root-of-the-server]__1s3le4h9_7i45._.js
```

`frontend/patches/*.patch` are applied by the image's `pnpm install`
(`pnpm.patchedDependencies` in `frontend/package.json`).

## Metadata (scheme consistency)

```
issuer                    http://192.168.20.7:13000/api/auth
authorization_endpoint    http://192.168.20.7:13000/api/auth/oauth2/authorize
token_endpoint            http://192.168.20.7:13000/api/auth/oauth2/token
registration_endpoint     http://192.168.20.7:13000/api/auth/oauth2/register
userinfo_endpoint         http://192.168.20.7:13000/api/auth/oauth2/userinfo
```

```
{"resource":"http://192.168.20.7:13000/mcp",
 "authorization_servers":["http://192.168.20.7:13000/"], ...}
Www-Authenticate: Bearer resource_metadata="http://192.168.20.7:13000/.well-known/oauth-protected-resource/mcp"
```

## End-to-end OAuth + MCP over http

| step | result |
|---|---|
| `POST /api/auth/sign-in/email` | 200, `Set-Cookie: better-auth.session_token=…; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax` (no `Secure`, no `__Secure-` prefix) |
| `POST /api/auth/oauth2/register` | 201 |
| `GET /api/auth/oauth2/authorize` | 302 → `/oauth/consent?…` |
| `POST /api/auth/oauth2/consent` | 200, `iss=http%3A%2F%2F192.168.20.7%3A13000%2Fapi%2Fauth` |
| `POST /api/auth/oauth2/token` | 200 (PKCE S256) |
| `POST /mcp initialize` | 200, `Mcp-Session-Id` issued |
| `notifications/initialized` | 202 |
| `tools/list` | 200, 9 tools |
| `tools/call check_readiness` | 200 (`ready:false` — no connection/semantic layer yet) |

Probe OAuth clients/tokens/consents were deleted from `frontend.*` afterwards.

## UI

`GET /settings/mcp` with a session → 200; the page renders
`http://192.168.20.7:13000/mcp` and the client snippets; the settings nav lists
13 sections including **MCP Integration** (verified in a real browser).

## Stack

`./status.sh` → exit 0; `ao-caddy` logs `HTTP/2 skipped because it requires
TLS` (expected) and `:80`/`:443` stay free. `systemctl --user restart
auto-ontology.service` brings the whole stack back on the local images with
`AUTO_ONTOLOGY_*_URL=http://…`.

## Static

`npx tsc --noEmit` OK · `npx eslint lib app/settings/mcp auth` OK ·
`npx vitest run lib/mcp.test.ts i18n` 18 passed · `bash -n` on every script.
