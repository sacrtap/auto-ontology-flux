# Implement — plain HTTP for the Podman stack

Order matters: the patches must exist before the image build, and the app must
boot (patched) before the compose/Caddy switch can be verified.

## Steps

1. **Patch `@better-auth/mcp`** (`validateMcpResource`): accept any absolute
   http(s) resource URL; keep the credentials/fragment/query refusals.
2. **Patch `@better-auth/oauth-provider`** (`validateIssuerUrl`): keep the
   configured scheme, strip query/fragment only.
3. **Wire patches into the repo**: `frontend/patches/*.patch` +
   `package.json` `pnpm.patchedDependencies`; `frontend/Dockerfile` deps stage
   copies `patches/` with the manifests.
4. **Compose/Caddy**: `http://` site address, `auto_https off`, delete
   `ca-export`, `ao_ca`, `ao_caddy_*` volumes, MCP `SSL_CERT_FILE` and mount.
5. **Scripts**: `up.sh`/`status.sh` drop `ao-ca-export` and `-k`;
   `trust-ca.sh` + `caddy-root.crt` removed.
6. **Env/docs**: `.env` and `env.example` → `http://…`; README rewrite of the
   TLS/CA sections; compose comments.
7. **Rebuild + redeploy**: frontend image, then `COMPOSE_FILE=… ./up.sh`.
8. **Verify** (PRD acceptance criteria), including the signed-in settings page.

## Validation gates

- `pnpm build` (image build) succeeds → patches applied inside the container.
- `./status.sh` exits 0.
- AS/protected-resource metadata scheme-consistent.
- DCR → consent → token → `initialize` → `tools/list` over `http://`.
- `GET /settings/mcp` 200 with the http endpoint rendered.
- `npx tsc --noEmit`, `npx eslint`, `npx vitest run lib/mcp.test.ts i18n`.

## Rollback

`git checkout -- deploy/podman frontend/package.json frontend/pnpm-lock.yaml
frontend/Dockerfile` and rebuild the frontend image; nothing in Postgres or the
volumes changes (sessions stay valid because the origin is the same host/port,
only the scheme differs — better-auth derives cookie security from `baseURL`,
so the cookie name changes from `__Secure-` prefixed to plain and users sign in
once more).
