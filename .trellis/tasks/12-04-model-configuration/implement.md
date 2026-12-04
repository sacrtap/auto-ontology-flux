# Implementation plan — Model configuration in Settings

Order matters: the Python resolver is the foundation, the UI is last. Each phase
ends with a check that takes seconds.

Context for every phase: `design.md` in this directory, `CLAUDE.md`, and the
subsystem-specific notes in `research/call-sites.md`.

## Phase 1 — Config store and resolver (Python)

Files:

- `auto_ontology/infra/model_settings.py` (new)
- `auto_ontology/utils/model_config.py`
- `auto_ontology/infra/tests/test_model_settings.py` (new)

Steps:

1. In `model_settings.py`: dataclasses `Provider`, `RoleSettings`, `ModelConfig`;
   `load_model_config()` reading `frontend.configurations` key `model_config`
   through `auto_ontology.infra.postgres.get_postgres_connection_string()`, TTL
   cache from `MODEL_CONFIG_CACHE_TTL_S` (default 5.0), `threading.Lock` around
   load, `invalidate_model_config()`, and `get_role_settings(role)`.
2. Parsing is total: any exception, non-JSON, wrong version, missing provider, or
   kind mismatch ⇒ `ModelConfig(providers=(), roles={})`. Log once per load
   failure at `warning`, not per call.
3. `API_KEY` for a role comes from the provider; an empty stored key is `""`
   (keyless NIM), not "fall back to env" — an explicit assignment means exactly
   that provider.
4. `utils/model_config.resolve(prefix, field)`: for the four role prefixes, DB
   first; otherwise the existing chain unchanged. Keep the function signature and
   the legacy env names.
5. Tests: precedence (db > role env > default env > legacy > builtin), malformed
   JSON, unknown provider id, kind mismatch, TTL expiry with a fake clock, and
   `invalidate_model_config()` making a rewrite visible immediately.

Verify:

```bash
uv run pytest auto_ontology/infra/tests/test_model_settings.py auto_ontology/utils/tests/test_model_config.py -q
uv run ruff check auto_ontology/infra auto_ontology/utils
```

## Phase 2 — Remove import-time capture at every call site

Files: `utils/llm_invoke.py`, `utils/embedding.py`, `utils/rerank.py`,
`utils/retriever.py`, `semantic/semantic_fk.py`, `server/chat/worker.py`.

Steps:

1. `llm_invoke.py`: drop the module constants; add
   `_chat_settings(prefix)` returning endpoint/key/model/api_style/temperature/
   max_tokens/timeout from `get_role_settings()` merged over
   `LLM_INVOKE_TIMEOUT_S` and the call arguments. `_build_client` gains
   `api_style: str | None` and `timeout_s: float`; `None` style keeps the exact
   prefix test. ChatOpenAI receives `temperature` only when the provider set one.
2. `embedding.py`: `get_embed_params()` resolves per call and applies
   `batch_size`/`max_concurrent`/`timeout_s` overrides. Keep the client cache
   keyed by `(base_url, api_key)`.
3. `rerank.py`: `get_rerank_kwargs()` resolves per call; `_TIMEOUT_S` stays the
   fallback unless a provider `timeout_s` is set (add it to the kwargs dict and
   use it in `rerank_hits`).
4. `retriever.py`: `Retriever(vdb, embed_params=None)`; both singleton getters
   pass no params so `embed_query` resolves per query. Update
   `utils/tests/test_retriever.py` only if it asserts the captured object.
5. `semantic_fk.py`: replace `_EMBED_*` reads with `get_embed_params()` where it
   builds its retriever/checks the key.
6. `worker.py`: move the follow-up client construction into the `_MSG_ASK`
   branch; same try order. Update `server/chat/tests` that patch
   `get_non_reasoning_llm_client` if they assumed one call at init.

Verify:

```bash
uv run pytest auto_ontology/utils/tests -q
uv run pytest auto_ontology/semantic/tests auto_ontology/server/chat/tests -q
uv run ruff check auto_ontology/
```

## Phase 3 — Backend test/reload/effective endpoints

Files: `auto_ontology/server/model_config/{__init__,router}.py` (new),
`auto_ontology/server/model_config/tests/test_router.py` (new),
`auto_ontology/server/__main__.py`.

Steps:

1. `POST /api/configurations/models/test` (router file lives under
   `server/model_config/`, paths match the Next proxy): pydantic request as in
   `design.md` §4; merge
   stored provider → draft; probe with `httpx` (chat/embed/rerank shapes);
   never raise for upstream failures — return `{ok:false, status, error}`.
   Timeout `provider.timeout_s or 30`.
2. `GET /api/configurations/models/effective`: for each role call `resolve()` for
   endpoint/model and report `source` (`database` when `get_role_settings()`
   returned it, else `environment` when an env value exists, else `builtin`),
   `key_set` (never the key), `provider_id`, `kind`.
3. Mount the router in `create_app()` next to the other routers. Do not expose a
   reload route (see design.md §4).
4. Tests with `httpx.MockTransport` for the three probe shapes (200, 401, wrong
   dimension) and for effective-source selection; use monkeypatched
   `get_role_settings`/env, no network.

Verify:

```bash
uv run pytest auto_ontology/server/model_config/tests -q
uv run python -m dev_tools.generate_backend_openapi
git diff --stat docs/openapi/backend.json
```

## Phase 4 — Frontend data layer and permissions

Files: `frontend/lib/modelConfig.ts` (new),
`frontend/app/api/configurations/models/route.ts`, `openapi.ts` (new),
`.../models/effective/route.ts`, `openapi.ts` (new),
`.../models/test/route.ts`, `openapi.ts` (new),
`frontend/auth/access.json`, `frontend/auth/auth-access.ts`,
`auto_ontology/server/users/access.json` (generated).

Steps:

1. `modelConfig.ts`: types, zod schemas (URL http(s), non-empty model, at least
   one kind, role kind matches, embed requires dimension 2048 when assigned),
   `maskProviders()` (strip `api_key`, add `api_key_set` + `api_key_hint`),
   `mergeProviderSecrets()` for PUT (blank/absent key keeps stored), and the
   defaults table used only for form placeholders (documented as display-only).
2. `GET`/`PUT` routes use `withPermission({ modelConfig: ['read'|'manage'] })`,
   Prisma `configuration.findUnique/upsert` with key `'model_config'`. PUT
   responds 400 with a field-level error for invalid assignments. No reload
   call: the 5 s TTL is the hot-reload bound.
3. `effective` and `test` routes: `withPermission(...)(proxyToBackend)`.
4. Permissions: add the namespace to admin in `access.json`, extend the
   `Resource`/`Action` types, run the generator.

Verify:

```bash
cd frontend && npx prettier --check app/api/configurations/models lib/modelConfig.ts
cd frontend && pnpm lint
uv run python -m dev_tools.generate_permission_resource && git diff --stat auto_ontology/server/users/access.json
uv run pytest auto_ontology/server/users/tests/test_permissions.py -q
```

## Phase 5 — UI, nav, i18n

Files: `frontend/app/settings/models/page.tsx`, `ModelSettingsView.tsx`,
`ProviderDialog.tsx` (new); `frontend/components/settings/SettingsNav.tsx`;
`frontend/i18n/messages/en/settings.ts`, `zh-CN/settings.ts`.

Steps:

1. Page is a thin server component rendering `ModelSettingsView` (client).
2. Providers section: table + add/edit dialog with the kind checkboxes and the
   full parameter set, each blank field labelled with its default. Delete asks
   for confirmation and, if the provider is assigned, clears those roles.
3. Test button per selected kind; result line shows ok/latency/status and
   embed dimensions. Saving a provider as `EMBED` requires the last probe to have
   reported 2048; the dialog shows an inline error otherwise, and the role
   selector greys out non-2048 providers.
4. Role section: four rows, `<select>` of compatible providers plus
   "Environment default" (null), effective source badge from the `effective`
   route, and a warning banner when changing `EMBED` (vectors must be rebuilt).
5. Nav item + messages; add the same keys to zh-CN with `typeof en` typing.

Verify:

```bash
cd frontend && pnpm lint:i18n
cd frontend && pnpm build
```

## Phase 6 — Docs and full gates

1. `README.md`: replace the "`DEFAULT_MODELS_*` is the only way" framing with
   "Settings > Model Configuration first, env as fallback", and document the
   hot-reload window and the embed-dimension constraint.
2. Regenerate both OpenAPI outputs (`backend` then `pnpm openapi`), check the
   `mcp/` copy if the generator writes one.
3. Full gates:

```bash
uv run ruff check auto_ontology/ && uv run ruff format --check auto_ontology/
uv run pytest auto_ontology/infra auto_ontology/utils auto_ontology/server/model_config auto_ontology/server/users -q
cd frontend && npx prettier --check . && pnpm lint && pnpm build
```

## Risks to watch while implementing

- `resolve()` is called from hot loops (per row in embed ingestion). The TTL
  cache must make a call cheap: one lock + one float compare on the hit path,
  no allocation of dataclasses per call. Return the cached `ModelConfig` object.
- `psycopg.connect` costs a connection per TTL miss; reuse the same one-shot
  connect pattern as `feature_flags.py` (no pool) and never block for more than
  3 s (`connect_timeout`).
- Do not import `model_settings` at module import time in `utils/model_config.py`
  in a way that creates a cycle: `infra.model_settings` must not import
  `utils.model_config`.