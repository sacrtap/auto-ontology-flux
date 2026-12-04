# Model configuration in Settings

## Goal

Admins can add custom model endpoints (base URL, API key, model name and the
parameters this project actually uses), verify an endpoint before saving, map the
project's four model roles to saved models, and have the change take effect
without restarting any service.

## Background (confirmed by inspection)

- The project has four model roles: `REASONING` and `NON_REASONING` (OpenAI-compatible
  chat), `EMBED` (`/embeddings`), `RERANK` (NVIDIA `/rerank` or `/rankings` schema,
  chosen by URL). `README.md:439-455`, `auto_ontology/utils/model_config.py`.
- Every role is three env fields — `<ROLE>_ENDPOINT`, `<ROLE>_API_KEY`, `<ROLE>_MODEL` —
  falling back per field to `DEFAULT_MODELS_<FIELD>`, then to a legacy name
  (`NVIDIA_API_KEY`/`BASE_URL`/`MODEL_NAME`), then to a built-in default selected by
  the API key prefix. `auto_ontology/utils/model_config.py:71-100`.
- Chat clients are built by `auto_ontology/utils/llm_invoke.py:221-310`; `openai/`,
  `azure/` and `aws/` model prefixes go through `ChatOpenAI`, everything else through
  `ChatNVIDIA`. Embeddings go through the OpenAI SDK with NVIDIA-only `extra_body`
  fields (`input_type`, `truncate`, `modality`). Rerank posts a different JSON schema
  per URL shape.
- **Hot reload blocker:** all of the above are resolved into module-level constants at
  import time (`embedding.py:56-58`, `rerank.py:32-34`, `llm_invoke.py:202-211`,
  `semantic_fk.py:115-117`). Changing env or config after boot has no effect.
- Chat runs in long-lived spawned subprocesses that also cache a follow-up LLM client
  built once (`server/chat/worker.py:104-112`), so a config change must not depend on
  process restart.
- The store already has a general `configurations` key/value table owned by the
  frontend (Prisma) and read directly by Python services with psycopg
  (`auto_ontology/infra/feature_flags.py`). Settings pages under `/settings` are
  admin-only (`frontend/app/settings/layout.tsx`), and per-section writes go through
  Next.js route handlers backed by Prisma.
- pgvector tables are fixed at `vector(2048)` (`auto_ontology/vdb/postgres.py:195`,
  `:309-321`), so an embedding model that does not emit 2048 dimensions cannot be used
  without re-indexing.

## Requirements

### R1 — Model provider management

- A new admin-only Settings section, "Model Configuration" (`/settings/models`), lists
  saved model providers and lets an admin create, edit and delete them.
- A provider record holds: display name, base URL, API key, and one or more of the
  three endpoint shapes this project uses:
  - **chat**: model id, client compatibility (`auto` by model prefix, `openai`, or
    `nvidia`), optional temperature, optional `max_tokens`, optional `timeout_s`.
  - **embed**: model id, optional `batch_size`, `max_concurrent`, `timeout_s`;
    reported dimensions (informational, must be 2048 to be assignable to `EMBED`).
  - **rerank**: full ranking URL (schema auto-detected exactly as
    `utils/rerank.py` does), model id, optional `timeout_s`.
- The form states every parameter with its default, so an admin never has to read
  `model_config.py` to know what is configurable.
- API keys are write-only from the browser: reads return a mask plus a
  `has_api_key` flag, and submitting an empty key on edit keeps the stored one.

### R2 — Test before save

- A test action validates a candidate provider against the live endpoint, per
  endpoint shape, and reports: success/failure, HTTP status or transport error,
  latency, and — for embed — the vector dimension.
- The probe sends the same request shape production sends (OpenAI chat completions;
  OpenAI embeddings including the NVIDIA `extra_body`; the rerank payload matching
  the URL's schema), so a green test is evidence the saved config will work.
- Testing an existing provider may reuse the stored key without re-typing it.

### R3 — Role assignment

- The page maps each of the four roles to a saved provider that supports the role's
  kind. Chat roles require chat support, `EMBED` requires embed support with
  dimensions = 2048, `RERANK` requires rerank support.
- Each role row shows the *effective* configuration and its source:
  `database` (saved here), `environment` (role/default env vars), or `builtin`
  (compiled-in default). Unassigning a role reverts it to the env/builtin fallback.

### R4 — Precedence and compatibility

- A saved assignment overrides environment variables for that role; environment is
  the fallback when no assignment exists. Deployments that never touch the page keep
  their current behaviour exactly (existing `resolve()` order preserved beneath the
  database layer).
- Changing the `EMBED` assignment invalidates every stored vector for the previous
  model; the page warns before saving and does not silently re-embed.

### R5 — Hot reload

- A save applies to subsequent model calls in every service (API, chat worker
  subprocesses, ingestion service) within 10 seconds, with no restart.
- No model client, retriever, or cached LLM captured at import time may keep serving
  the previous configuration.

### R6 — Access control

- Read requires a new `modelConfig:read` permission; write and test require
  `modelConfig:manage`. Only the admin role holds either. The permission is added to
  the shared vocabulary, `access.json`, and the Python permission copy.

## Acceptance Criteria

- [ ] AC1: With no saved config, `GET /api/configurations/models` reports each role's
      source as `environment` or `builtin`, matching `resolve()`; existing Python tests
      for env resolution pass unchanged.
- [ ] AC2: An admin saves a provider + role assignments; `GET` returns them with masked
      keys; a second save that omits `api_key` keeps the previous key.
- [ ] AC3: `POST /api/configurations/models/test` against a stub OpenAI-compatible
      endpoint returns ok + latency; against a wrong URL/key returns a non-2xx failure
      with the upstream status; an embed response of 1024 dimensions is reported as
      such and saving it as `EMBED` is rejected with a message naming the requirement.
- [ ] AC4: After saving a new chat/embed provider, a backend process that already
      imported the modules resolves the new endpoint within 10 s (verified by a test
      that patches the config row and calls `get_embed_params()`/`get_llm_client`
      again without resetting modules).
- [ ] AC5: The chat worker's follow-up step uses the currently saved model, not the
      one cached at worker start.
- [ ] AC6: Non-admin users get 403 from every model-config route and do not see the
      nav item; the rest of `/settings` is unchanged.
- [ ] AC7: Repo gates pass: `uv run ruff check auto_ontology/`, targeted pytest,
      `uv run pytest auto_ontology/infra`, `pnpm prettier --check`,
      `pnpm lint`, `pnpm build`, regenerated OpenAPI files committed.

## Out of Scope

- Automatic re-embedding / index rebuild after changing the `EMBED` model.
- Vault-backed secret storage; keys are stored in the `configurations` row (decided
  with the user).
- Non-OpenAI wire protocols (Anthropic-native, Bedrock-native).
- Per-user or per-zone model overrides.
- Editing global knobs that are not per-role: `LLM_MAX_INFLIGHT`, retry counts.

## Open Questions

None blocking.
