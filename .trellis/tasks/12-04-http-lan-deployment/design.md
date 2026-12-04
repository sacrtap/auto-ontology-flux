# Plain-HTTP LAN deployment

## Change boundary

Smallest behavior gap: today the stack refuses to boot unless the MCP resource
is `https` off loopback, and it advertises a mismatched `https` issuer when the
origin is `http`. Operators want one `http://<lan-ip>:13000` origin.

Where the behavior lives (not where it is convenient to intercept):

| concern | file |
|---|---|
| resource/issuer https policy | `frontend/node_modules/@better-auth/{mcp,oauth-provider}` (patched) |
| public origin, TLS termination | `deploy/podman/Caddyfile`, `deploy/podman/.env` |
| CA plumbing to remove | `deploy/podman/docker-compose.yml` (`ca-export`, `ao_ca`, `SSL_CERT_FILE`), `deploy/podman/trust-ca.sh`, `caddy-root.crt` |
| operator surface | `deploy/podman/{up.sh,status.sh,README.md,env.example}` |
| image content | `frontend/Dockerfile` (must copy `patches/` before `pnpm install`) |

Not doing: Helm chart (real deployments keep https), MCP Python server (no
https constraint), any auth semantics change.

## 1. Dependency patches

`pnpm patch` on the two packages, one hunk each. Both keep their non-scheme
validation (absolute URL, no credentials, no query, no fragment).

`@better-auth/mcp` — `validateMcpResource`:

```js
// before
if (url.protocol !== "https:" && !(url.protocol === "http:" && isLoopbackHost(url.hostname)))
	throw new TypeError("MCP resource URL must use HTTPS, except for localhost or loopback IP development URLs");
// after
if (url.protocol !== "https:" && url.protocol !== "http:")
	throw new TypeError("MCP resource URL must be an absolute http(s) URL");
```

`@better-auth/oauth-provider` — `validateIssuerUrl`:

```js
// before
if (url.protocol !== "https:" && !isLoopbackHost(url.host)) url.protocol = "https:";
// after: keep the configured scheme; strip query/fragment only
```

Why both: the first throws at plugin construction (module init → every route
500s); the second silently rewrites `issuer` while endpoints keep `baseURL`'s
scheme, and MCP clients compare `authorization_servers` from the
protected-resource metadata with the AS metadata `issuer`.

Patch files land in `frontend/patches/`, registered through
`pnpm.patchedDependencies`. The Docker `deps` stage copies `patches/` next to
`package.json` so `pnpm install --frozen-lockfile` applies them inside the
image.

## 2. Origin

`deploy/podman/.env`:

```
APP_URL=http://192.168.20.7:13000
AUTO_ONTOLOGY_MCP_PUBLIC_URL=http://192.168.20.7:13000
```

`Caddyfile`: site address `http://{$AO_PUBLIC_HOST}:{$AO_PUBLIC_PORT}`, global
`auto_https off`, no `tls internal`, no CA volumes. Path routing is unchanged
(`/mcp*` and `/.well-known/oauth-protected-resource*` → MCP, everything else →
frontend).

`docker-compose.yml`: drop `ca-export`, `ao_ca`, `ao_caddy_data`,
`ao_caddy_config`, and the MCP container's `SSL_CERT_FILE` + CA mount.
`up.sh`/`status.sh`: drop `ao-ca-export` from the gate list and the `-k`
curl flags. `trust-ca.sh` and `caddy-root.crt` are deleted.

## 3. Rebuild and redeploy

```
podman build -t localhost/auto-ontology-frontend:local \
  -f frontend/Dockerfile --build-arg PYTHON_API_URL=http://auto-ontology:3001 frontend
COMPOSE_FILE=docker-compose.yml:docker-compose.local.yml ./up.sh
```

Backend and MCP images are unchanged in this task (no Python edits), so only
the frontend image is rebuilt; `up.sh` recreates the containers whose config
changed (caddy, mcp) and restarts the rest.

## 4. Verification

1. `./status.sh` → exit 0, all surfaces on `http://`.
2. AS metadata: `issuer` and endpoints all `http://192.168.20.7:13000`.
3. Protected-resource metadata: `resource=http://…/mcp`,
   `authorization_servers=[http://…]`.
4. Full OAuth: DCR 201 → authorize 302 → consent 200 → token 200 →
   `initialize` 200 → `tools/list` 200 (9 tools) → `check_readiness` 200.
5. Signed-in `GET /settings/mcp` 200, page shows `http://192.168.20.7:13000/mcp`.
6. `pnpm build` inside the image build; `tsc --noEmit`, `eslint`, `vitest` on
   the touched frontend files.
