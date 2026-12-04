# Research — model configuration call sites

Evidence gathered by reading the tree at task creation. Line numbers refer to the
files as of 2026-12-04; treat them as hints, verify before editing.

## 1. Role model

`README.md` §Models and `auto_ontology/utils/model_config.py`:

- Four roles: `REASONING`, `NON_REASONING`, `EMBED`, `RERANK`.
- Each role reads `<ROLE>_ENDPOINT`, `<ROLE>_API_KEY`, `<ROLE>_MODEL`.
- Field fallback: role env → `DEFAULT_MODELS_<FIELD>` → legacy
  (`API_KEY`→`NVIDIA_API_KEY`, `ENDPOINT`→`BASE_URL`, `MODEL`→`MODEL_NAME`) →
  built-in default chosen by API-key prefix (`sk-` vs `nvapi-`, else `sk-`).
- `resolve(prefix, field)` implements exactly that, returning `""` when nothing is
  set. It is called once per field at module import in every consumer below.

## 2. Consumers that snapshot values at import

| File | Module constants | Effect of a change |
|---|---|---|
| `auto_ontology/utils/llm_invoke.py` | `_BASE_URL`, `_MODEL_NAME`, `_API_KEY`, `_NON_REASONING_*` | `get_llm_client`/`get_non_reasoning_llm_client` keep using the boot-time trio. |
| `auto_ontology/utils/embedding.py` | `_EMBED_ENDPOINT`, `_EMBED_MODEL`, `_EMBED_API_KEY` | `get_embed_params()` returns boot-time values. |
| `auto_ontology/utils/rerank.py` | `_RERANK_ENDPOINT/_MODEL/_API_KEY` | `get_rerank_kwargs()` returns boot-time values. |
| `auto_ontology/semantic/semantic_fk.py` | `_EMBED_ENDPOINT/_MODEL/_API_KEY` (also `EMBED_API_KEY` presence check) | its private retriever embeds with boot-time values. |

`utils/retriever.py` additionally captures `get_embed_params()` inside two
module-level singletons (`_data_retriever`, `_semantic_retriever`, created in
`get_data_objects_retriever`/`get_semantic_objects_retriever`), so even a fixed
`get_embed_params()` would not reach them. `Retriever.query` → `_embed_query` →
`embed_query(text, self.embed_params)`; `embed_query` already accepts
`params=None` and then calls `get_embed_params()`.

`server/chat/worker.py` builds `follow_up_llm` once before the `while True:` ask
loop (primary `get_non_reasoning_llm_client(max_tokens=4096)`, fallback
`get_llm_client(max_tokens=4096)`, else `None`), and the client is passed into
`resolve_follow_up` for every ask. Workers are spawned subprocesses that live
across requests and are reused by `server/chat/worker.py`'s pool, so the
"restart fixes it" assumption does not hold for chat.

## 3. Client construction details that the test probes must match

`utils/llm_invoke.py`:

- `openai/`, `azure/`, `aws/` model prefixes → `ChatOpenAI(model, api_key,
  base_url, max_tokens, timeout=LLM_INVOKE_TIMEOUT_S, max_retries=0)`, and
  **temperature is deliberately omitted** (gpt-5.x/o-series reject explicit
  values).
- Everything else → `ChatNVIDIA(model, api_key, base_url, temperature,
  max_tokens)` plus a `_TimeoutSession` override on `client._client`.
- `get_llm_client` raises `EnvironmentError` when the key is empty; the same for
  the non-reasoning variant. Providers with no key must therefore not be
  assignable to chat roles.

`utils/embedding.py`:

- Endpoint normalization: `_base_url()` strips a trailing `/embeddings`, because
  configs carry both `.../v1` and `.../v1/embeddings`.
- Client key `(base_url, api_key)`; placeholder key `"unused"` and
  `extra_headers=None if api_key else _NO_AUTH` (`Authorization: Omit()`).
- Request: `embeddings.create(model, input, encoding_format="float",
  extra_body={"input_type","truncate":"END","modality"})`.
- `_TEXT_PREFIXED_MODELS = ("nemotron-3.5-embed-1b-nvfp4",)` gets
  `"query: "`/`"passage: "` written into the text instead of relying on
  `input_type`.
- `EmbedParams`: `model_name`, `embed_invoke_url`, `api_key` (`repr=False`),
  `embed_modality="text"`, `inference_batch_size=32`,
  `nim_http_max_concurrent=32`, `request_timeout_s=600.0`.
- Interactive paths use 60 s/1 retry; ingest uses `params.request_timeout_s` and
  5 retries.

`utils/rerank.py`:

- `_ranking_url()`: URL ending in `/reranking`, `/ranking` or `/rerank` is used
  as is; otherwise `/v1/ranking` is appended.
- `/rerank` URLs use the v1 payload (`query`, `documents`, `top_n`,
  `relevance_score`); everything else uses the NeMo payload (`query.text`,
  `passages[]`, `truncate`, `logit`).
- `_scores` posts with `httpx.post(..., timeout=_TIMEOUT_S)` where `_TIMEOUT_S =
  30.0`.

## 4. Storage and permissions patterns to copy

- `frontend/app/api/configurations/sql-query-timeout/route.ts` + `openapi.ts`:
  `withPermission({ visualization: ['read'|'manage'] })`, `jsonApiError`,
  Prisma `configuration.findUnique/upsert`, zod schema exported from `openapi.ts`
  and reused by the handler.
- `frontend/lib/configurations.ts`: key constants; `readOptInFlag` /
  `readOptOutFlag` conventions.
- `auto_ontology/infra/feature_flags.py`: `_read_configuration_row(key)` with
  `psycopg.connect(get_postgres_connection_string(), connect_timeout=3)`,
  schema-qualified `frontend.configurations`, all exceptions swallowed with a
  default. Copy the connection pattern, not the per-call read (we add a TTL
  cache).
- `frontend/auth/access.json` is the source of truth for roles/permissions;
  `dev_tools/generate_permission_resource.py` writes
  `auto_ontology/server/users/access.json`; `auto_ontology/server/users/tests/test_permissions.py`
  enforces the copies match. `frontend/auth/auth-access.ts` imports the JSON and
  declares the resource union.
- `/settings` is admin-only at the layout (`requireAdmin()`), and the nav rail
  hides it for non-admins; per-route `withPermission` is still required.

## 5. Tests that pin the current behavior (must be updated, not deleted)

- `auto_ontology/utils/tests/test_llm_invoke.py` sets
  `_NON_REASONING_API_KEY` and patches `_build_client` (lines ~232-235, ~345-346);
  these move to patching the new settings function or the resolver.
- `auto_ontology/utils/tests/test_retriever.py` constructs `Retriever` with an
  explicit `EmbedParams` in places; the constructor keeps accepting it.
- `auto_ontology/utils/tests/test_embedding.py`,
  `test_rerank.py`, `test_model_config.py` currently monkeypatch env before
  calling functions; they should keep passing once `resolve()` is per call, and
  `test_model_config.py` gains DB-precedence cases.

## 6. Constraints discovered

- pgvector tables are `vector(2048)` (`auto_ontology/vdb/postgres.py`), so an
  embed provider whose probe reports another dimension must be refused for the
  `EMBED` role.
- Embedding and query must use the same model; switching `EMBED` invalidates the
  index. The UI warns; no automatic re-embed.
- `LiteLLM` connection errors are retryable in `llm_invoke`'s fallback logic; do
  not change retry classification while touching the client builders.
