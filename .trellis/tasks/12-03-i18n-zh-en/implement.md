# Implementation plan — Chinese/English language switching

Order matters: S1 (frontend foundation) and S7 (backend locale module) have no
shared files and can run first. S2–S6 and S8 consume S1's catalog/provider
contract. Nothing outside its slice's file list may be edited by a slice.

## Slice map and file ownership

| Slice | Owns | Depends on |
| --- | --- | --- |
| S1 Foundation | `frontend/package.json`, `pnpm-lock.yaml`, `next.config.ts`, `app/layout.tsx`, `app/globals.css`, `i18n/**`, `types/next-intl.d.ts`, `common/LocaleSwitcher.tsx`, `api/requests.ts`, `auth/proxy-backend.ts`, `common/date.ts`, `lib/queries/{tags,zones,connections}.ts`, `frontend/scripts/check-i18n.ts` | — |
| S2 Chrome/common | `common/*` except `LocaleSwitcher.tsx`/`date.ts`, `contexts/BreadcrumbContext.tsx`, `messages/*/common.ts` | S1 |
| S3 Chat | `components/chatPage/**`, `lib/useChat.ts`, `lib/answerMessages.ts`, `app/chat/**`, `api/chat.ts`, `types/chat.ts`, `messages/*/chat.ts` | S1 |
| S4 Data areas | `app/{discovery,terms,exploration,data,analysis,analytics}/**`, `components/{discoveryPage,termsPage,explorationPage,dataPage,analysisPage,analyticsPage,ResultChart}/**`, `lib/data/tree-focus-page.ts`, `messages/*/{discovery,terms,exploration,data,analysis,analytics}.ts` | S1 |
| S5 Settings/account | `app/settings/**`, `app/account/**`, `components/{settings,connectionsPage,apiTokensPage}/**`, `enums/connection.ts`, `messages/*/{settings,account}.ts` | S1 |
| S6 Auth/public | `app/{login,invite,oauth,admin}/**`, `app/api/auth/**` (no edits), `messages/*/auth.ts` | S1 |
| S7 Backend | `auto_ontology/i18n.py`, `auto_ontology/server/i18n.py`, `auto_ontology/server/__main__.py`, `auto_ontology/server/chat/{helpers,router,worker}.py`, `auto_ontology/retrieval/text_to_sql/{node_labels,main,state}.py`, `retrieval/text_to_sql/{react/agent,react/prompts,react/loop,agents/sql_unconstructable}.py`, backend tests | — |
| S8 API routes | `app/api/**` except `auth/**`, `messages/*/apiErrors.ts` | S1 |
| S9 Integration | coverage allowlist, notices, final fixes | all |

Shared catalog contract:

- `Common` namespace (S2) holds only cross-page verbs/labels: save, cancel,
  delete, edit, create, update, remove, close, back, next, previous, search,
  loading, retry, error, noData, optional, required, confirm, actions.
- Every other slice puts strings in its own area namespace. If a slice needs a
  new `Common` key, it uses its own area namespace instead of editing
  `common.ts`.
- S1 creates every `messages/{en,zh-CN}/*.ts` file with an empty object and
  wires it into `index.ts`, so slices only fill their own files.

## S1 — Frontend foundation

1. `corepack pnpm install --frozen-lockfile` in `frontend/`, then
   `corepack pnpm add next-intl@4.16.3` (updates `package.json` + lockfile).
2. Add `i18n/config.ts` (`LOCALES`, `Locale`, `DEFAULT_LOCALE`,
   `LOCALE_COOKIE = 'NEXT_LOCALE'`, `isLocale`, `matchLocale`).
3. Add `i18n/messages/en/index.ts` merging all area modules; same for
   `zh-CN/index.ts`; create empty area modules for both locales.
4. Add `i18n/request.ts` (`cookies()` → `headers()` → `en`) and
   `i18n/actions.ts` (`setLocale`: validate, set cookie 1 year, `SameSite=Lax`,
   `revalidatePath('/', 'layout')`).
5. `next.config.ts`: `createNextIntlPlugin('./i18n/request.ts')`.
6. `app/layout.tsx`: `const locale = await getLocale()`; `<html lang={locale}>`;
   wrap children with `NextIntlClientProvider`; `generateMetadata` with
   `getTranslations('Metadata')` preserving the `Auto Ontology - %s` template.
7. `common/LocaleSwitcher.tsx`: `menu` variant (for `UserMenu`) and `inline`
   variant (auth screens). Calls `setLocale` then `router.refresh()`; disabled
   while pending; labels "中文" / "English"; `aria-label` translated.
8. `app/globals.css`: add `'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC'`
   after `system-ui` in `--font-sans`.
9. `common/date.ts`: import `dayjs/locale/zh-cn`; add `formatDate(value,
   format, locale)` plus `useFormatDate()`; keep numeric formats unchanged.
10. `api/requests.ts`: `Accept-Language` interceptor (cookie in browser,
    explicit `locale` argument on the server, default `en`); extend
    `extractServerMessage` to prefer `message`, then `detail`, then `error`.
11. `auth/proxy-backend.ts`: forward incoming `accept-language` (default `en`).
12. `lib/queries/{tags,zones,connections}.ts`: accept `locale` and pass it to
    the server-side `requests` call; `app/layout.tsx` prefetches with the
    request locale. Confirm `app/settings/semantic-compilation/page.tsx` also
    passes it if it reads the API server-side.
13. `types/next-intl.d.ts`: `AppConfig` augmentation with `Locale` and
    `Messages: typeof en`.
14. Add `frontend/scripts/check-i18n.ts` (ts-morph): fail on JSX text nodes and
    `aria-label`/`placeholder`/`title`/`alt`/`error` string literals not routed
    through a catalog, with an explicit allowlist for brands/SQL/identifiers.
    Add `"lint:i18n": "tsx scripts/check-i18n.ts"` to `package.json`.

## S2 — Chrome and shared components

- `NavRail`, `AppTopBar`, `Breadcrumbs`, `GlobalSearch*`, `UserMenu` (insert
  the `LocaleSwitcher` menu item), `SidePanel`, `SinglePage*`, `Popover*`,
  `modal/*`, `Table` (translate `defaultRangeText`), `EmptyState`, `SearchInput`,
  `TagInput`, `Toast` default title, `FileUpload`, `ProgressBar`, `Spinner`
  labels, `OwnersSelect`, `OwnerLabel`.
- Fill `messages/*/common.ts` with the `Common`/`Nav`/`TopBar` namespaces.
- Every `aria-label`, `title`, `placeholder`, `alt` in these files.

## S3 — Chat

- `ChatView`, `ChatInput`, `ChatSidebar`, `MessageBubble`, `ThinkingMessage`,
  `MessageList`, `SemanticNotReady`, `DynamicTable`, `FormattedContent`.
- `useChat`: send `language: useLocale()` through `streamChat`; replace
  `GENERIC_ANSWER_ERROR`/`CONVERSATION_IN_PROGRESS` display strings with
  translated text but keep 409 detection on the stable English `detail`
  (`message === 'Conversation in progress'`) or HTTP status.
- `api/chat.ts` + `types/chat.ts`: `language` field; prefer `message` over
  `detail` for the visible error.
- Timestamps via `useFormatDate()`.

## S4 — Data areas

- Discovery, Glossary, Exploration, Data, Analysis, Analytics pages, layouts,
  components, empty/loading/error states, chart titles/toolbars/tables.
- `ResultChart/scale.ts`: locale parameter from `useLocale()`; keep USD and
  numeric output stable for `en`.
- `lib/data/tree-focus-page.ts`: `labelKey` per node, resolved at render.
- Fill the six area namespaces.

## S5 — Settings and account

- Settings nav/labels, Connections wizard (including
  `enums/connection.ts`: convert `CONNECTION_FIELDS` label/placeholder/hint and
  option labels to message keys resolved at render), Zones, Tags, Rules, PII,
  Semantic Input, Users, SSO, Semantic Compilation, Agent Settings,
  Import/Export, API tokens, account pages.
- Dates via `useFormatDate()`; `Never`/`Created`/`Expires` localized.
- Fill `settings`/`account` namespaces.

## S6 — Auth and public screens

- Login (password/SSO, errors, loading, `aria-label`s), invite set-password,
  OAuth consent/handoff, admin redirect layout, `app/terms/page.tsx` loading
  header (Glossary header is S4's; keep one owner).
- Place the inline `LocaleSwitcher` on login/invite/consent.
- Fill `auth` namespace.

## S7 — Backend

1. Add `auto_ontology/i18n.py`: `supported_locale`, `locale_from_header`,
   `tr(text, locale, **params)`, exact + regex catalogs for the 32 static and
   42 authored f-string details; English returns the input unchanged.
2. Add `auto_ontology/server/i18n.py` exception handler and install it in
   `server/__main__.py`; English body byte-identical, `zh-CN` adds `message`.
3. `node_labels.py`: `NODE_LABELS_ZH` + `node_label(name, language)`;
   `main._build_thoughts_summary(log, language)`; router relabel uses
   `slot.language`.
4. `react/agent._tool_thought(call, language)`; `SQLUnconstructableAgent`
   default text; stream-failure prefixes in `router._pump` and
   `main.stream_agent_response`.
5. `ChatRequest.language`; `_Slot.language`; `PrewarmedWorker.submit(...,
   language)`; worker tuple + `agent_payload['language']`;
   `AgentRequest.language`; `_build_state` copies it.
6. `react/prompts.py`: `LANGUAGE_DIRECTIVES`, pass `language` through
   `system_prompt_for`/`no_sql_system_prompt`, `PREDICT_SYSTEM_PROMPT`;
   `run_episode`/`ToolContext` carry it; retitle `submit.response` to
   "plain-language sentences".
7. Tests: locale resolution, exact/regex translation + fallback, handler shape
   (en unchanged, zh additive), `node_label`/`_tool_thought`, worker tuple
   carries `language` (existing `test_worker.py` pattern).

## S8 — Next route handler errors

- Replace `error:`/`new Response` literals under `app/api/**` (excluding
  `auth/**`) with `getTranslations('ApiErrors')` lookups; add
  `frontend/lib/server/apiErrors.ts` if a shared helper reduces duplication.
- Fill `messages/*/apiErrors.ts`; keep keys semantic (`jsonBodyRequired`,
  `tokenNameRequired`, …).
- Ensure proxied upstream bodies pass through untouched (the backend already
  supplies `message`).

## S9 — Integration and verification

1. `frontend/scripts/check-i18n.ts` allowlist review; no unapproved hits.
2. `THIRD_PARTY_NOTICES.md`: add `next-intl | 4.16.3 | MIT |
   https://github.com/amannn/next-intl` under frontend runtime dependencies.
3. Update `frontend/README.md` only if a new developer-facing convention needs
   documenting (i18n layout, coverage command).
4. Full verification (below), fix regressions, run once more.

## Validation commands

```bash
# frontend (from frontend/)
corepack pnpm lint
corepack pnpm exec tsc --noEmit
corepack pnpm exec vitest run
corepack pnpm lint:i18n
corepack pnpm build

# backend (from repo root; requires uv + project deps)
uv run pytest auto_ontology/server/chat/tests auto_ontology/retrieval/text_to_sql/tests -q
uv run pytest auto_ontology/server/tests -q

# manual smoke (requires Postgres + .env)
docker/podman compose up -d postgres
corepack pnpm dev
# open /login with Accept-Language en and zh-CN; switch; walk each nav page;
# chat a question in zh-CN and verify prose/labels/SQL.
```

If `uv`, Postgres, or dependencies are unavailable, report the exact command
and blocker instead of claiming the check passed.

## Risky files / rollback points

- `app/layout.tsx` — provider/locale; verify login and authenticated shells
  after the change. Roll back by hardcoding `locale = 'en'`.
- `api/requests.ts` — every API call depends on it; run lint/tsc/build before
  merging other slices.
- `server/chat/worker.py` tuple — a mismatch silently drops language; keep the
  submit/parse order in one edit and test the tuple.
- `server/__main__.py` handler — return the default Starlette response for
  unhandled/English cases so existing tests stay byte-identical.
- `react/prompts.py` — append directives only; do not alter existing prompt
  bodies, or benchmarked behavior changes for English.
- Large catalogs — a wrong key fails `tsc`; a wrong ICU brace fails at render,
  so smoke every namespace touched.

## Definition of done

- PRD acceptance criteria AC1–AC12 verified or explicitly blocked with evidence.
- Coverage script clean; English output unchanged; English backend bodies
  byte-identical.
- Frontend lint/type/build/tests pass; backend targeted tests pass.
- Notices updated.
## Verification results (2026-12-03)

Frontend (`frontend/`):

```text
pnpm exec prettier --check .        all matched files use Prettier style
pnpm exec tsc --noEmit              clean
pnpm lint                           0 errors, 1 pre-existing warning (UserMenu window.location)
pnpm lint:i18n                      no un-catalogued user-visible strings
pnpm exec vitest run                4 files, 18 tests passed
pnpm build                          succeeded (all routes dynamic)
pnpm openapi                        regenerated docs/openapi/auto-ontology-api.json + MCP copy
```

Backend (`.venv`, Python 3.12):

```text
uv run pytest auto_ontology/tests/test_i18n.py \
  auto_ontology/server/tests/test_i18n_handler.py \
  auto_ontology/server/chat/tests \
  auto_ontology/retrieval/text_to_sql/tests -q        862 passed
uv run pytest auto_ontology/server -q                  289 passed
ruff check <touched backend paths>                     clean
```

`uv run pytest` on the full repo reported 1527 passed, 19 skipped, 1
environmental failure: `retrieval/kumo/tests/test_wiring.py` needs the optional
`kumo` extra (`kumo-relational-client`), which is not installed by `uv sync`.

Manual smoke (production `next start`, disposable Postgres + Alembic + seeded
admin, headless browser):

- `/login` with `Accept-Language: zh-CN` → `<html lang="zh-CN">`, Chinese form,
  switcher labeled “English”; with `en` → English, switcher “中文”.
- Switching in place sets `NEXT_LOCALE`, updates `<html lang>` and all client
  copy without a reload; switching back restores English.
- `NEXT_LOCALE=en` + `Accept-Language: zh-CN` renders English (cookie wins);
  an invalid cookie is ignored and the header decides.
- Signed in: chat, discovery, glossary, analysis, exploration, data, analytics,
  users/tags/rules/connections/API-token settings all render Chinese chrome and
  copy; titles become `Auto Ontology - 设置` etc.
- `POST /api/api-tokens` with `NEXT_LOCALE=zh-CN` returned
  `{"error":"令牌名称不能为空。"}`; the failed-password path shows
  “邮箱或密码无效。”.
- Backend page data was unavailable in this environment (the Python API was
  not started), so data-backed list bodies showed localized error/retry states
  rather than content.

Commit was not created: `git commit` fails with “committer identity is not
configured” and the repository has no `user.name`/`user.email`. All changes
remain in the worktree for the owner to commit.
