# Auto Ontology on local Podman (rootless, LAN HTTP)

Runs the released 1.3.0 images — backend, ingestion, frontend, MCP — with
`pgvector/pgvector:pg17` on one machine, behind Caddy on a single HTTP origin.

## Why plain HTTP (and what it costs)

One origin, no certificate to distribute: the UI, the OAuth authorization
server and the MCP resource are all `http://<AO_PUBLIC_HOST>:<AO_PUBLIC_PORT>`.

Better Auth@1.7.4 does not allow that on its own — it throws while constructing
the MCP plugin unless the resource URL is `https://` or loopback, and it
rewrites a non-loopback issuer to `https://`. `frontend/patches/` relaxes
exactly those two checks (`@better-auth/mcp`, `@better-auth/oauth-provider`),
and the frontend image applies them at `pnpm install`. Reverting this origin to
https means reverting those patches too; upgrading better-auth means re-checking
both hunks.

The cost is real: passwords, session cookies and MCP bearer tokens cross the
LAN unencrypted. Keep this deployment on a trusted network. Sessions are issued
as plain `better-auth.session_token` (`HttpOnly`, `SameSite=Lax`, no `Secure`),
so the scheme change signs everyone in again once.

## Ports

| Surface | Address |
|---|---|
| UI + MCP | `http://192.168.20.7:13000` (MCP at `/mcp`) |
| FastAPI (internal) | `127.0.0.1:13001` |
| Ingestion (internal) | `127.0.0.1:13002` |
| Frontend (internal) | `127.0.0.1:13010` |
| MCP (internal) | `127.0.0.1:13013` |
| Postgres | `127.0.0.1:15432` |

Only Caddy listens on the LAN. Everything else is loopback: the backend trusts
the `x-auto-ontology-user-id` header, so anything that can reach `:13001` can
act as any user.

Change `AO_PUBLIC_HOST`/`AO_PUBLIC_PORT` in `.env` if the address moves — and
`APP_URL` with it, because sessions, CSRF checks and the MCP audience are all
pinned to that one origin. Give the host a static DHCP lease.

## One-time setup

```bash
# 1. Compose provider (rootless podman has none by default)
mkdir -p ~/.docker/cli-plugins
curl -fsSL -o ~/.docker/cli-plugins/docker-compose \
  https://github.com/docker/compose/releases/latest/download/docker-compose-linux-x86_64
chmod +x ~/.docker/cli-plugins/docker-compose
podman compose version

# 2. Env file with real secrets
cd deploy/podman
cp env.example .env && chmod 600 .env
openssl rand -hex 32   # AUTH_SECRET
# fill: AUTH_SECRET, POSTGRES_PASSWORD, AUTO_ONTOLOGY_ADMIN_EMAIL/PASSWORD,
#       DEFAULT_MODELS_API_KEY (nvapi-…, not the sample), AO_PUBLIC_HOST
# RERANK_ENDPOINT/RERANK_MODEL are already in env.example and must stay:
# with DEFAULT_MODELS_* set, the per-field fallback would otherwise hand
# rerank the chat endpoint and model, and every rerank call would fail into
# its "first candidate" fallback.

# 3. Start
./up.sh
```

## Lifecycle

```bash
./up.sh                 # up + wait for the HTTP origin, migrations, healthchecks
                        # (auto-layers docker-compose.local.yml when the local
                        #  images exist; set COMPOSE_FILE to override)
./status.sh             # containers, one-shot exit codes, HTTP surfaces
./down.sh               # stop, keep ao_pgdata
./down.sh --wipe        # stop and delete the database (asks for confirmation)
./install-service.sh --now   # systemd --user unit, starts at boot
```

## What runs, in order

`postgres` → `pg-wait` → `ao-migrate` (Alembic, `public` schema) and
`ao-frontend-migrate` (Prisma, `frontend` schema) → `auto-ontology` (FastAPI) and
`ao-ingestion` → `backend-wait` → `ao-frontend` (seeds the bootstrap admin at
boot) → `ao-caddy` → `ao-mcp`.

## Podman-specific notes

- **No `depends_on: service_healthy`.** Rootless Podman only runs an image's
  HEALTHCHECK when a timer or an operator invokes `podman healthcheck run`, so
  health never leaves `starting` by itself. Ordering uses one-shot gate
  services with `service_completed_successfully`, which Podman honors. The
  `healthcheck:` blocks are for manual `podman healthcheck run <container>`;
  `./up.sh` records one round so `podman ps` shows the real state.
- **MCP runs with `network_mode: host`.** The MCP server both calls and
  advertises `AUTO_ONTOLOGY_API_URL`, so that value must be the public origin
  and must be reachable from inside the container. Host networking makes
  `http://192.168.20.7:13000` resolve to Caddy on the same machine, and being
  plain HTTP nothing has to be trusted for token verification.
- **No local build.** Images are pinned to the published tags; a local build
  needs PyPI and npm inside the build, and this host's PyPI egress is
  unreliable. To build instead, use the repository-root `Makefile` targets and
  change the `image:` lines here.
- `down.sh` keeps `ao_pgdata`; `--wipe` deletes the database.

## Connect an MCP client

```json
{
  "mcpServers": {
    "auto-ontology": { "url": "http://192.168.20.7:13000/mcp" }
  }
}
```

No token in the config: the client registers through OAuth, opens
`http://192.168.20.7:13000` for the normal login page, and runs as that user.
Nothing has to be installed on the client machine first.

## Verify

```bash
./status.sh
curl -o /dev/null -w '%{http_code}\n' http://192.168.20.7:13000/                       # 200 after login redirect
curl -o /dev/null -w '%{http_code}\n' http://192.168.20.7:13000/mcp                     # 401 (alive, unauthenticated)
curl -s http://192.168.20.7:13000/.well-known/oauth-authorization-server | jq -r .issuer   # http://192.168.20.7:13000/api/auth
```

Then sign in and add a source database under Settings → Connections. Nothing is
catalogued or embedded until then; `calculated: false` from
`/api/semantic-compilation/status` on a fresh install is expected.

## Troubleshooting

| Symptom | Cause |
|---|---|
| MCP client insists on an `https` resource | Some clients require it (the spec says SHOULD); this deployment cannot serve it without the patches being reverted |
| Every page 500s, log `MCP resource URL must use HTTPS` | `frontend/patches/` missing — the image was built without them |
| Every page fails with a Better Auth default-secret error | `AUTH_SECRET` empty in `.env` |
| Login 404s / CSRF failures | `APP_URL` differs from the origin in the browser (must be `http://<AO_PUBLIC_HOST>:<AO_PUBLIC_PORT>`) |
| `ao-migrate` exits non-zero | Postgres unreachable or a failed revision: `podman logs ao-migrate` |
| `ao-mcp` restarts, cannot reach `AUTO_ONTOLOGY_API_URL` | Caddy or the frontend is down; `podman logs ao-mcp` |
| `ao-frontend` restarts, `[seed-admin] failed` | Backend was not accepting; `podman logs auto-ontology` |
| Chat answers error out | `DEFAULT_MODELS_API_KEY` still the sample/placeholder |
| Bridge-table owner always the first candidate, log `Rerank failed … falling back` | `RERANK_ENDPOINT`/`RERANK_MODEL` unset, so rerank inherits the chat triplet from `DEFAULT_MODELS_*` |
| First `up.sh` takes 1–2 min | With a placeholder key the backend's startup model probe waits out a 60 s timeout per triplet. A real key starts in seconds. |
| Port already in use | Change `AO_PUBLIC_PORT` / internal ports in `.env`, then `./up.sh` |