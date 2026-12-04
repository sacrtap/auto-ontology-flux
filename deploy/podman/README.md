# Auto Ontology on local Podman (rootless, LAN HTTPS)

Runs the released 1.3.0 images — backend, ingestion, frontend, MCP — with
`pgvector/pgvector:pg17` on one machine, behind Caddy on a single HTTPS origin.

## Why HTTPS on the LAN

Two product constraints force it:

- Better Auth rejects an MCP resource URL that is not `https://` unless it is
  loopback, and reports its OAuth issuer as `https://` for any non-loopback
  host. Over plain HTTP the discovery document is self-contradictory and MCP
  sign-in cannot complete.
- With HTTPS, sessions are issued as `__Secure-better-auth.session_token`
  (`Secure`, `HttpOnly`, `SameSite=Lax`).

Caddy does `tls internal`: it generates a local CA (kept in the `ao_caddy_data`
volume) and issues a 12-hour certificate for the LAN IP, renewing itself. Every
client that opens the UI or uses MCP has to trust that CA once —
`./trust-ca.sh` exports it and prints the install commands.

## Ports

| Surface | Address |
|---|---|
| UI + MCP | `https://192.168.20.7:13000` (MCP at `/mcp`) |
| FastAPI (internal) | `127.0.0.1:13001` |
| Ingestion (internal) | `127.0.0.1:13002` |
| Frontend (internal) | `127.0.0.1:13010` |
| MCP (internal) | `127.0.0.1:13013` |
| Postgres | `127.0.0.1:15432` |

Only Caddy listens on the LAN. Everything else is loopback: the backend trusts
the `x-auto-ontology-user-id` header, so anything that can reach `:13001` can
act as any user.

Change `AO_PUBLIC_HOST`/`AO_PUBLIC_PORT` in `.env` if the address moves — and
`APP_URL` with it, because sessions, CSRF checks, the certificate and the MCP
audience are all pinned to that one origin. Give the host a static DHCP lease.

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

# 3. Start, then trust the local CA on each client machine
./up.sh
./trust-ca.sh
```

## Lifecycle

```bash
./up.sh                 # up + wait for the HTTPS origin, migrations, healthchecks
./status.sh             # containers, one-shot exit codes, HTTPS surfaces
./down.sh               # stop, keep ao_pgdata and the CA volume
./down.sh --wipe        # stop and delete the database (asks for confirmation)
./trust-ca.sh           # export the CA + print install instructions
./install-service.sh --now   # systemd --user unit, starts at boot
```

## What runs, in order

`postgres` → `pg-wait` → `ao-migrate` (Alembic, `public` schema) and
`ao-frontend-migrate` (Prisma, `frontend` schema) → `auto-ontology` (FastAPI) and
`ao-ingestion` → `backend-wait` → `ao-frontend` (seeds the bootstrap admin at
boot) → `ao-caddy` → `ca-export` (publishes Caddy's CA world-readable) →
`ao-mcp`.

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
  `https://192.168.20.7:13000` resolve to Caddy on the same machine.
- **`ca-export` exists because Caddy writes the CA `0600` as root**, which the
  non-root MCP user cannot read. The one-shot copies it to the `ao_ca` volume
  with mode 644; MCP points `SSL_CERT_FILE` at it. Without this, token
  verification fails with `SSL: CERTIFICATE_VERIFY_FAILED`.
- **No local build.** Images are pinned to the published tags; a local build
  needs PyPI and npm inside the build, and this host's PyPI egress is
  unreliable. To build instead, use the repository-root `Makefile` targets and
  change the `image:` lines here.
- `down.sh` keeps `ao_pgdata` and `ao_caddy_data`; `--wipe` deletes the
  database. Deleting `ao_caddy_data` regenerates the CA — every client must
  trust it again.

## Connect an MCP client

```json
{
  "mcpServers": {
    "auto-ontology": { "url": "https://192.168.20.7:13000/mcp" }
  }
}
```

No token in the config: the client registers through OAuth, opens
`https://192.168.20.7:13000` for the normal login page, and runs as that user.
The client machine must trust `caddy-root.crt`, or the endpoint is rejected
before OAuth starts.

## Verify

```bash
./status.sh
curl --cacert caddy-root.crt -o /dev/null -w '%{http_code}\n' https://192.168.20.7:13000/                       # 200 after login redirect
curl --cacert caddy-root.crt -o /dev/null -w '%{http_code}\n' https://192.168.20.7:13000/mcp                     # 401 (alive, unauthenticated)
curl --cacert caddy-root.crt https://192.168.20.7:13000/.well-known/oauth-authorization-server | jq -r .issuer   # https://192.168.20.7:13000/api/auth
```

Then sign in and add a source database under Settings → Connections. Nothing is
catalogued or embedded until then; `calculated: false` from
`/api/semantic-compilation/status` on a fresh install is expected.

## Troubleshooting

| Symptom | Cause |
|---|---|
| Browser warns about the certificate | `caddy-root.crt` not installed — `./trust-ca.sh` |
| MCP client refuses the URL / TLS error | Same CA missing on the client machine |
| Every page fails with a Better Auth default-secret error | `AUTH_SECRET` empty in `.env` |
| Login 404s / CSRF failures | `APP_URL` differs from the origin in the browser (must be `https://<AO_PUBLIC_HOST>:<AO_PUBLIC_PORT>`) |
| `ao-migrate` exits non-zero | Postgres unreachable or a failed revision: `podman logs ao-migrate` |
| `ao-mcp` restarts, `CERTIFICATE_VERIFY_FAILED` | `ao_ca` empty: check `podman logs ao-ca-export`, then `./up.sh` |
| `ao-frontend` restarts, `[seed-admin] failed` | Backend was not accepting; `podman logs auto-ontology` |
| Chat answers error out | `DEFAULT_MODELS_API_KEY` still the sample/placeholder |
| Bridge-table owner always the first candidate, log `Rerank failed … falling back` | `RERANK_ENDPOINT`/`RERANK_MODEL` unset, so rerank inherits the chat triplet from `DEFAULT_MODELS_*` |
| First `up.sh` takes 1–2 min | With a placeholder key the backend's startup model probe waits out a 60 s timeout per triplet. A real key starts in seconds. |
| Port already in use | Change `AO_PUBLIC_PORT` / internal ports in `.env`, then `./up.sh` |