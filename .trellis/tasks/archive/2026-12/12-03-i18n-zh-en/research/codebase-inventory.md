# i18n surface inventory

Evidence gathered 2026-12-03 on `main` (1ea6c1cb). Line numbers are from that
state.

## Frontend

- Next.js `16.4.6`, React `19.2.4`, TypeScript strict, Tailwind 4, pnpm
  `10.34.3` (`frontend/package.json`), lockfile v9.
- App Router: 144 `.tsx` under `app/`, `components/`, `common/`, `contexts/`;
  101 are `'use client'`, 43 are Server Components.
- No i18n package, no message catalog, no locale state. `app/layout.tsx:99`
  hardcodes `<html lang="en">`.
- Root layout is already request-dynamic: `getCurrentSession()`,
  `headers()`, three React Query prefetches (`app/layout.tsx:75-77`), so
  cookie-based locale adds no static-rendering regression.
- Server Components with visible text: `app/terms/page.tsx` (loading header),
  `app/invite/[token]/page.tsx`, `common/OwnersSelect.tsx`,
  `common/OwnerLabel.tsx`.
- Page metadata is static `export const metadata` in several layouts/pages
  (e.g. `app/settings/layout.tsx` `title: 'Settings'`).
- String volume (mechanical counts, over-counting some comments):
  - 298 capitalized standalone string literals in `app/ common/ components/ lib/`.
  - 220 `label:` / `title:` config strings; `enums/connection.ts` alone has 79
    label/placeholder/hint entries.
  - 146 `error:` / `new Response(...)` strings under `app/api/**`.
  - Heavy files: `components/explorationPage/ExplorationView.tsx` (19),
    `components/termsPage/TermsView.tsx` (12),
    `app/settings/semantic-input/page.tsx` (11),
    `components/discoveryPage/DiscoveryFiltersPanel.tsx` (10),
    `common/SinglePageComposer.tsx` (10), `components/chatPage/ChatSidebar.tsx` (6).
- User-visible attributes not caught by JSX text scans: `aria-label`,
  `placeholder`, `title`, `alt`, `EmptyState title`, `Toast` default title.
- Config-driven labels: `enums/connection.ts` (`CONNECTION_FIELDS` consumed by
  `ConnectionModal.tsx`, `steps/ConnectionConnectStep.tsx`,
  `steps/ConnectionTypeStep.tsx`), `components/settings/SettingsNav.tsx`,
  `common/NavRail.tsx` (`navItems`), `lib/data/tree-focus-page.ts`.
- Third-party design system `@nvidia/foundations-react-core` `^0.604.1`:
  only `Tooltip`, `Spinner`, `Table`/Pagination primitives are imported.
  Pagination range text is supplied by `common/Table.tsx:49` (`defaultRangeText`),
  so its visible text is ours. Library-internal English `aria-label`s
  ("Go to previous page") cannot be overridden without upstream changes.
- Dates: `common/date.ts:9` `formatDate()` uses dayjs with English `MMM`
  tokens; 20 call sites across settings, analytics, API tokens, chat.
- Numbers/charts: `components/ResultChart/scale.ts` hardcodes `'en-US'` for
  axis/percentage/currency formatting; `common/GlobalSearchTabs.tsx`
  uses browser-default `toLocaleString()`.
- API client: `api/requests.ts` axios instance, `extractServerMessage()`
  (`:33`) reads only `detail` (FastAPI) and `error` (Next routes). No
  Accept-Language header.
- Backend proxy: `auth/proxy-backend.ts` rebuilds headers and forwards only
  `Accept` / `Content-Type`; `app/api/chat/{completions,watch,cancel}` and
  `app/api/configurations/semantic-compilation` fetch the Python API directly.
- Chat client: `lib/useChat.ts:16` detects the 409 "Conversation in progress"
  by comparing the English detail string at `:481`. `lib/answerMessages.ts:20`
  has `GENERIC_ANSWER_ERROR` in English.

## Backend (Python / FastAPI)

- `auto_ontology/server/chat/helpers.py:32` `ChatRequest` has no language field;
  `auto_ontology/retrieval/text_to_sql/state.py:24` `AgentRequest` likewise.
- Chat runs in a prewarmed **subprocess** (`auto_ontology/server/chat/worker.py`,
  spawned via multiprocessing). `PrewarmedWorker.submit()` (`:250`) queues the
  question tuple; `_worker_loop` builds `agent_payload` (`:190`), so any new
  chat setting must be added to the tuple, `submit()`, `agent_payload`, and
  `AgentRequest`.
- User-visible labels: `auto_ontology/retrieval/text_to_sql/node_labels.py:20`
  `NODE_LABELS` (3 entries) used by `server/chat/router.py:453` for live step
  events and `retrieval/text_to_sql/main.py:183` for the persisted-ish
  `thoughts` summary.
- User-visible thoughts: `retrieval/text_to_sql/react/agent.py:46`
  `_tool_thought()` builds English strings shown in the thinking bubble;
  `record_thought` stores them in `path_state["thoughts_log"]`.
- Fallback answer text: `retrieval/text_to_sql/agents/sql_unconstructable.py:67`
  "SQL can't be constructed from the data.".
- AI prose: the ReAct agent's `submit` tool produces the answer `response`
  (`react/prompts.py:476-491`, description says "plain-English sentences").
  System prompts built by `prompts.system_prompt_for()` (`:900`) and
  `no_sql_system_prompt()` (`:867`), invoked from `react/loop.py:342`.
  Prediction answers come from `PREDICT_SYSTEM_PROMPT`.
- HTTP errors: 120 `HTTPException(detail=...)` sites outside tests:
  32 static strings, 42 f-strings, 46 pass-through expressions
  (`str(exc)`, `exc.errors()`). Frontend shows the FastAPI `detail` via
  `api/requests.ts`.
- Error responses are produced by FastAPI's default handler; `server/__main__.py:81`
  creates the app without custom exception handlers.
- The chat SSE error path uses English prefixes: `server/chat/router.py:485`
  "Agent stream failed: …" and `retrieval/text_to_sql/main.py:286`
  "Agent failed after …".
- Persistence stores only assistant `response` + `sql_code`
  (`server/chat/router.py:401-439`); step labels/thoughts are not persisted, so
  history needs no retranslation.

## Environment / verification

- `frontend/node_modules` absent; pnpm is available through `corepack`
  (`corepack pnpm --version` → 10.34.3). `npm view next-intl version` → 4.16.3,
  peer deps allow Next 16 / React 19.
- No `.env`, no local Postgres; podman exists but no running containers.
  Python 3.10 system interpreter lacks project dependencies (`uv` absent), so
  backend `pytest` may not run locally; state this explicitly if it blocks.
- Frontend has one Vitest file (`components/ResultChart/export-csv.test.ts`),
  no test script and no vitest config; checks are `pnpm lint`,
  `pnpm exec tsc --noEmit`, `pnpm build`, plus the existing test via
  `pnpm exec vitest run`.