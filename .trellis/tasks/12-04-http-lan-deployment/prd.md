# Serve the Podman deployment over plain HTTP and redeploy

## Goal

The rootless-Podman stack (`deploy/podman/`) currently terminates TLS with
Caddy's local CA, which forces every client machine to import `caddy-root.crt`
before the UI or the MCP endpoint works. The operator wants **no HTTPS at all**:
one `http://<lan-ip>:13000` origin for the UI and for MCP, no CA trust step.

The frontend image is also stale (built `2026-12-04 02:44 UTC`), so the MCP
integration page added in `12-04-mcp-integration-settings` is not deployed
(`/settings/mcp` → 404 on the LAN origin). This task rebuilds and redeploys it.

## Background (measured)

`better-auth@1.7.4` refuses a non-loopback **http** MCP resource in two places,
so flipping `.env` to `http://` alone bricks the app:

| location | code | effect |
|---|---|---|
| `@better-auth/mcp/dist/index.mjs:25` | `validateMcpResource()` throws unless `https:` or loopback http | `mcp({ resource })` runs at `auth/auth.ts` module init → `proxy.ts` import → **every route 500s**, `/api/health` included |
| `@better-auth/oauth-provider/dist/authorize-zWEGx4ky.mjs:5354` | `validateIssuerUrl()` rewrites a non-loopback http scheme to `https` | AS metadata advertises `issuer=https://…` while `authorization_endpoint`/`token_endpoint` stay `http://…`; MCP clients reject the mismatch |

The Python MCP server (`mcp/`) has no https constraint: it advertises
`AUTO_ONTOLOGY_API_URL` as the authorization server and
`AUTO_ONTOLOGY_MCP_PUBLIC_URL` as its own base URL, both scheme-agnostic.

Verified end to end over `https://192.168.20.7:13000` before this change:
protected-resource metadata 200, DCR 201, consent 200, token 200,
`initialize` 200 (`serverInfo auto-ontology 1.3.0`), `tools/list` 200 (9 tools).

## Requirements

1. The LAN origin is `http://${AO_PUBLIC_HOST}:${AO_PUBLIC_PORT}` — UI, OAuth
   authorization server and MCP resource on the same origin, same port.
2. No client-side CA trust and no `ca-export`/`SSL_CERT_FILE` plumbing.
3. `pnpm patch` the two better-auth packages so the app boots and the OAuth
   metadata is self-consistent over http; patches must be applied by the
   Docker build (`patches/` + `pnpm.patchedDependencies`).
4. Rebuild `localhost/auto-ontology-frontend:local` and redeploy the stack; the
   deployed image must contain `/settings/mcp`.
5. Documentation that describes the TLS/CA design (`deploy/podman/README.md`,
   `env.example`, compose comments, `up.sh`/`status.sh` output) must describe
   http instead. `trust-ca.sh` and the exported `caddy-root.crt` go away.
6. The Helm chart is **out of scope**: it targets real deployments with a real
   certificate and keeps `https` validation.

## Acceptance criteria

- `./status.sh` exits 0 with every surface on `http://…`.
- `curl http://192.168.20.7:13000/.well-known/oauth-authorization-server` →
  `issuer == "http://192.168.20.7:13000/api/auth"` and every endpoint `http://`.
- `curl …/.well-known/oauth-protected-resource/mcp` → `resource ==
  "http://192.168.20.7:13000/mcp"`, `authorization_servers ==
  ["http://192.168.20.7:13000"]`.
- Full OAuth + MCP flow over http: DCR → authorize → consent → token →
  `initialize` 200 → `tools/list` 200 (9 tools).
- Signed-in `GET /settings/mcp` → 200 and renders the MCP endpoint.
- `pnpm build` (image build) succeeds with the patches applied; `tsc`, `eslint`,
  `vitest` stay green.

## Risks

- Passwords, session cookies and bearer tokens cross the LAN in cleartext.
- `pnpm patch` pins two dependency files; a better-auth upgrade must re-check
  both hunks (the patch fails loudly if they no longer apply).
- Third-party MCP clients that insist on an `https` resource URL (spec says
  SHOULD, not MUST) would still refuse; the Python SDK used here does not.
