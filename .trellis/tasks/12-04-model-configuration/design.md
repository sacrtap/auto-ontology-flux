# Design — Model configuration in Settings

Status: proposed. Evidence paths are relative to the repo root at the commit that
introduced this task.

## 1. Decisions

| # | Decision | Rationale |
|---|---|---|
| D1 | Store the whole model configuration as one JSON row in the existing `frontend.configurations` table, key `model_config`. | The table already exists, is Prisma-owned, and Python already reads it directly (`auto_ontology/infra/feature_flags.py`). No migration, no second store. |
| D2 | Database assignment beats env for a role; env and built-in defaults remain the fallback beneath it (user decision). | Deployments that never open the page keep current behaviour bit-for-bit. |
| D3 | Read path is a new `auto_ontology/infra/model_settings.py` with a 5 s TTL cache and a cheap revision check; `utils/model_config.resolve()` delegates to it for the four known role prefixes. | Removes every import-time constant while keeping one resolver, so all call sites keep a single precedence rule. |
| D4 | Hot reload = resolve at call time + 5 s TTL. No cross-process broadcast. | Chat lives in spawned subprocesses that cannot receive an in-process signal; a 5 s upper bound is honest and needs no IPC. Saving also clears the API process cache immediately via a reload route. |
| D5 | Provider = display name + endpoint + key + one or more kind blocks (`chat`, `embed`, `rerank`); roles point at `provider_id` (+ kind). | One physical endpoint often serves several kinds; roles select what they need, and the UI can reject an incompatible assignment up front. |
| D6 | Testing runs in the Python backend, not in Next.js. | The probe must use the exact wire shapes production uses (ChatNVIDIA vs ChatOpenAI, NVIDIA `extra_body`, rerank schema by URL). Re-implementing them in TypeScript guarantees drift. |
| D7 | Keys never leave the server: reads return `api_key_set` + last-4 hint; PUT omitting/blanking `api_key` keeps the stored one. | A settings GET inside an admin page should not be a way to exfiltrate keys; blank-on-edit is the conventional keep semantics. |
| D8 | Embedding assignment is refused when the reported dimension ≠ 2048. | pgvector columns are `vector(2048)` (`auto_ontology/vdb/postgres.py`), so accepting it would only fail later at ingest. |
| D9 | No automatic re-embedding on `EMBED` change; the page warns. | Re-embedding is a long ingest job, not a settings save; out of scope per PRD. |

## 2. Stored schema (key `model_config`, `configurations.value` as JSON text)

```jsonc
{
  "version": 1,
  "providers": [
    {
      "id": "p_7f3c...",                 // server-generated, stable
      "name": "Build NVIDIA - Llama 3.3 70B",
      "base_url": "https://integrate.api.nvidia.com/v1",
      "api_key": "nvapi-...",            // never returned by GET
      "created_at": "2026-12-04T09:00:00Z",
      "updated_at": "2026-12-04T09:00:00Z",
      "chat": {
        "model": "meta/llama-3.3-70b-instruct",
        "api_style": null,                // null = infer from model prefix, as today
        "temperature": null,              // null = call-site default
        "max_tokens": null,               // null = call-site default
        "timeout_s": null                 // null = LLM_INVOKE_TIMEOUT_S
      },
      "embed": {
        "model": "nvidia/llama-3.2-nv-embedqa-1b-v2",
        "dimensions": 2048,               // last successful probe, informational
        "batch_size": null,               // null = EmbedParams default 32
        "max_concurrent": null,           // null = 32
        "timeout_s": null                 // null = 600
      },
      "rerank": {
        "url": "https://ai.api.nvidia.com/v1/retrieval/nvidia/reranking",
        "model": "nv-rerankqa-mistral-4b-v3",
        "timeout_s": null                 // null = 30
      }
    }
  ],
  "roles": {
    "REASONING": { "provider_id": "p_7f3c...", "kind": "chat" } | null,
    "NON_REASONING": null,
    "EMBED": null,
    "RERANK": null
  }
}
```

Invariants enforced by the frontend PUT (zod) and re-checked by the Python reader:

- `version === 1`; unknown top-level keys ignored, malformed JSON ⇒ empty config.
- `provider.id` unique, non-empty; `base_url`/rerank `url` http(s); `model` non-empty.
- At least one kind block per provider.
- `roles.<ROLE>.provider_id` must exist; `kind` must equal the role's required kind
  (`REASONING`/`NON_REASONING` ⇒ `chat`, `EMBED` ⇒ `embed`, `RERANK` ⇒ `rerank`).
- `EMBED` target must be an embed provider (dimension check happens on save, where the
  last probe result is available; the reader does not refuse to boot on a mismatch).

Absent row, unreadable row, malformed JSON, or an invalid assignment all resolve to
"no database layer" and the env chain applies. The reader never raises.

## 3. Resolution semantics (Python)

New module `auto_ontology/infra/model_settings.py`:

```python
KIND_BY_ROLE = {"REASONING": "chat", "NON_REASONING": "chat", "EMBED": "embed", "RERANK": "rerank"}

@dataclass(frozen=True)
class RoleSettings:
    endpoint: str; api_key: str; model: str
    # chat
    api_style: str | None; temperature: float | None; max_tokens: int | None; timeout_s: float | None
    # embed
    batch_size: int | None; max_concurrent: int | None

def load_model_config() -> ModelConfig        # TTL 5 s, env override MODEL_CONFIG_CACHE_TTL_S
def invalidate_model_config() -> None         # clears cache in this process
def get_role_settings(role: str) -> RoleSettings | None   # DB layer only
```

`utils/model_config.resolve(prefix, field)` becomes:

1. If `prefix` is a known role, `settings = get_role_settings(prefix)`; return the
   mapped field when non-empty (`ENDPOINT` ← endpoint, `API_KEY` ← api_key,
   `MODEL` ← model).
2. Otherwise, the existing chain: `<PREFIX>_<FIELD>`, `DEFAULT_MODELS_<FIELD>`, legacy
   name, built-in default by key prefix.

Call sites stop caching the result:

- `utils/llm_invoke.py`: delete `_BASE_URL/_MODEL_NAME/_API_KEY` and the
  `_NON_REASONING_*` trio; each `get_llm_client()`/`get_non_reasoning_llm_client()`
  call resolves once and passes endpoint/key/model/timeout/temperature/max_tokens to
  `_build_client`. `api_style` selection replaces the hardcoded prefix test:
  `"openai"` ⇒ `ChatOpenAI`, `"nvidia"` ⇒ `ChatNVIDIA`, `None` ⇒ current prefix rule.
  ChatOpenAI keeps omitting `temperature` unless the provider explicitly sets one.
- `utils/embedding.py`: delete `_EMBED_*`; `get_embed_params()` resolves each call and
  overrides `inference_batch_size`, `nim_http_max_concurrent`, `request_timeout_s`
  from the provider when set.
- `utils/rerank.py`: delete `_RERANK_*`; `get_rerank_kwargs()` resolves each call.
- `utils/retriever.py`: `Retriever.__init__(vdb, embed_params=None)`; the two
  singleton getters pass no params so `embed_query` resolves per query. The client
  cache in `embedding.py` is keyed by `(endpoint, api_key)`, so a model swap on the
  same endpoint reuses the client safely (model is per request).
- `semantic/semantic_fk.py`: `_build_retriever`/key checks call `resolve()` at use.
- `server/chat/worker.py`: build the follow-up LLM inside the `_MSG_ASK` branch
  instead of once before the loop; keep the same primary/fallback order.

Any call that needs a value at a specific instant gets it from a fresh `resolve()`;
nothing module-level may hold a model value.

## 4. Test endpoint

`POST /api/configurations/models/test` (Python FastAPI, new router
`auto_ontology/server/model_config/router.py`, mounted like the other server routers).

Request:

```jsonc
{
  "provider_id": "p_7f3c...",   // optional; load stored provider, including its key
  "kind": "chat" | "embed" | "rerank",
  "provider": {                   // optional draft; merged over the stored one
    "base_url": "...", "api_key": "...", "chat": {...}, "embed": {...}, "rerank": {...}
  }
}
```

Merge rules: stored provider (if `provider_id`) → draft fields override per key. A
blank/absent draft `api_key` reuses the stored key. A missing key is an error only for
kinds whose endpoint needs one; the same "keyless self-hosted NIM" allowance as
production (no `Authorization` header) applies.

Probes (each bounded by `timeout_s or 30 s`):

- chat: `POST {base_url}/chat/completions` with
  `{"model", "messages":[{"role":"user","content":"ping"}], "max_tokens": 1, "stream": false}`
  and `Authorization: Bearer …` when a key exists. This exercises the same endpoint
  ChatNVIDIA/ChatOpenAI reach; `api_style` affects only the client library, not the wire.
- embed: `POST {base_url}/embeddings` with `{"model", "input":["ping"],
  "encoding_format":"float"}` plus the NVIDIA `extra_body` fields when
  `api_style`/base URL say inference-api (`input_type: "query"`). Report
  `dimensions = len(data[0].embedding)` and `text_prefixed = model matches
  _TEXT_PREFIXED_MODELS`.
- rerank: reuse `utils/rerank.py`'s URL-shape selection and payload construction
  against `["ping", "pong"]`; success = a 2-element score vector.

Response (never 5xx for a bad endpoint):

```jsonc
{ "ok": true,  "latency_ms": 412, "status": 200, "dimensions": 2048 }
{ "ok": false, "latency_ms": 90,  "status": 401, "error": "Unauthorized: ..." }
```

There is no reload call across processes: the 5 s TTL is the contract, and a
save is visible to every service within it. `POST /api/configurations/models/reload`
is deliberately not exposed — a broadcast that only clears one process's cache
would imply a guarantee it cannot keep.

## 5. Frontend surface

- `frontend/app/settings/models/page.tsx` (server) + `ModelSettingsView.tsx` (client).
- Sections:
  1. **Providers** — table (name, base URL, models, kinds, key set) with Edit/Delete.
     Add/Edit opens a dialog with a kind selector (checkboxes) and per-kind fields;
     each field shows its default when blank.
  2. **Role assignment** — four rows, one `<select>` of compatible providers + "use
     environment default"; each row shows effective source (`database` /
     `environment` / `builtin`) and effective endpoint/model from the GET.
  3. **Test** — per provider/kind, a button that calls the test route and renders
     ok/latency/dimensions or the upstream error. The embed dialog blocks saving a
     provider assigned to `EMBED` unless the last probe reported 2048.
- Nav item added in `frontend/components/settings/SettingsNav.tsx` + `Settings.meta` /
  `Settings.nav` labels, and a full `Settings.models` message block in
  `i18n/messages/{en,zh-CN}/settings.ts` (zh-CN typed against en).
- Routes:
  - `GET /api/configurations/models` (Next + Prisma) → `{providers: [...masked],
    roles: {...}}`. Masking happens here; the key never enters the response.
  - `PUT /api/configurations/models` (Next + Prisma) → validates with zod, upserts
    the row, returns the masked shape. No cache-busting call: every reader's TTL
    is the documented bound.
  - `GET /api/configurations/models/effective` (Next proxy) → the Python route of
    the same path, `{ROLE: {source, endpoint, model, key_set,
    provider_id, kind}}` for all four roles. Computed by `resolve()`'s own code so
    the UI cannot drift from what the services actually use; a TypeScript
    re-implementation of the default tables would.
  - `POST /api/configurations/models/test` (Next proxy) → the Python route of the
    same path. Paths are identical so `proxyToBackend` can forward the pathname
    verbatim, which is also what lets the OpenAPI generator merge the backend
    schema into the public spec.
- Permissions: `modelConfig: ["read","manage"]` on `admin` only in
  `frontend/auth/access.json`; regenerate `auto_ontology/server/users/access.json`
  with `uv run python -m dev_tools.generate_permission_resource`; extend
  `frontend/auth/auth-access.ts` types. `/settings` stays `requireAdmin()`.

## 6. Hot-reload proof

A backend test creates the row through a stubbed reader (or a real psycopg connection
when `POSTGRES_*` is set), calls `get_embed_params()` → old value, rewrites the row,
calls `invalidate_model_config()`, calls `get_embed_params()` again → new value, all
without re-importing the module. A second test patches a stored role and asserts
`get_llm_client()` receives the new endpoint/model. TTL expiry is tested by injecting a
fake clock instead of sleeping.

A worker-level test asserts the follow-up LLM is built per `_MSG_ASK`: two asks with a
config change in between use different models.

## 7. Files

New:

- `auto_ontology/infra/model_settings.py`
- `auto_ontology/infra/tests/test_model_settings.py`
- `auto_ontology/server/model_config/__init__.py`, `router.py`, `tests/`
- `frontend/lib/modelConfig.ts` (types, zod schemas, mask/merge helpers, defaults table)
- `frontend/app/settings/models/page.tsx`, `ModelSettingsView.tsx`,
  `ProviderDialog.tsx`, `RoleAssignment.tsx`
- `frontend/app/api/configurations/models/route.ts`, `openapi.ts`
- `frontend/app/api/configurations/models/test/route.ts`, `openapi.ts`

Modified:

- `auto_ontology/utils/model_config.py` (DB layer first; keep signature)
- `auto_ontology/utils/llm_invoke.py`, `embedding.py`, `rerank.py`, `retriever.py`
- `auto_ontology/semantic/semantic_fk.py`
- `auto_ontology/server/chat/worker.py`
- `auto_ontology/server/app.py` (mount router)
- `frontend/auth/access.json`, `auto_ontology/server/users/access.json`,
  `frontend/auth/auth-access.ts`
- `frontend/components/settings/SettingsNav.tsx`
- `frontend/i18n/messages/en/settings.ts`, `frontend/i18n/messages/zh-CN/settings.ts`
- `README.md` model section (document the new precedence + page)
- `docs/openapi/backend.json`, `docs/openapi/auto-ontology-api.json` (+ `mcp/` copy)

## 8. Risks

- **Worker subprocesses** may run with an inherited env but their own DB connection;
  if Postgres is unreachable they fall back to env and log once per TTL window, never
  per call.
- **Two admins saving concurrently**: last write wins; the row is small and the page
  reloads after save. Acceptable for an admin-only singleton setting.
- **Key in the row** is plaintext in Postgres (user-approved). Document that DB access
  already implies connector credentials; Vault is out of scope.
- **Test endpoint** makes outbound requests from the API pod. That is the same
  network path chat already uses; the endpoint is admin-only and rate-limited only by
  the UI.
- **`api_style` inference** must stay byte-compatible when `null` so existing
  `openai/…` models keep using ChatOpenAI.
