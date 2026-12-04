# Add Chinese/English language switching

## Goal

Let a signed-in or anonymous user switch the Auto Ontology web app between
English and Simplified Chinese at runtime, without changing the URL. The
choice covers UI copy, accessibility text, page titles, dates/numbers, chat
step labels and thoughts, API error messages, and the language the agent
answers in. It persists in a cookie and defaults from the browser's
`Accept-Language`.

## Background

Evidence and file anchors: `research/codebase-inventory.md` and
`research/next-intl-notes.md`.

- The frontend is Next.js 16 App Router with no i18n library. All copy is
  hardcoded English (e.g. `common/NavRail.tsx:30`, `app/layout.tsx:99`).
- The root layout is already request-dynamic (session, `headers()`, React
  Query prefetches at `app/layout.tsx:75-77`), so a request-cookie locale does
  not lose static rendering.
- Chat labels and thoughts are produced by the Python agent
  (`node_labels.py:20`, `react/agent.py:46`) and the answer prose is written by
  the model from prompts in `react/prompts.py`.
- FastAPI error details reach the UI through `api/requests.ts:33`; the Next
  route handlers under `app/api/**` also emit English `error` strings.
- `next-intl@4.16.3` supports Next 16 / React 19 and cookie-based locale
  selection without URL routing (MIT; must be added to notices).

## In scope

- Runtime locale: `en` (default) and `zh-CN`.
- Locale negotiation order: `NEXT_LOCALE` cookie → `Accept-Language` → `en`.
- Switcher in the account menu and on public auth screens (`/login`,
  `/invite/*`, `/oauth/consent`).
- Every user-visible string in the web app: nav, pages, modals, forms,
  buttons, empty/loading/error states, tooltips, toasts, `aria-label`,
  `placeholder`, `title`, `alt`.
- Page metadata (`<title>`, description) generated per locale.
- Locale-aware dates, numbers, percentages, and chart/currency formatting;
  CJK font fallback.
- Backend user-visible strings: chat step labels, thinking text, unconstructable
  and stream-failure messages, and all translated HTTP error details.
- Agent answer language: chat prose follows the selected locale; SQL,
  identifiers, table/column names, and numeric values are unchanged.
- Next route handler error messages.
- Coverage test/script, type checks, build, notices.

## Out of scope

- Locale-prefixed URLs (`/en/...`, `/zh-CN/...`) and SEO alternates.
- Storing the locale on the user profile / cross-device sync (cookie only).
- Languages other than `en` and `zh-CN`; translation management systems.
- AI-generated content outside chat (analysis/PQL, semantic compilation,
  discovery descriptions).
- Re-translating already persisted English answers; history keeps the language
  it was produced in.
- Third-party library internal labels (`@nvidia/foundations-react-core`
  pagination arrow `aria-label`s).
- Pass-through upstream exception text (`str(exc)`) where the app does not
  author the message.
- Translating repository documentation, README, or API docs.

## Requirements

| ID | Requirement |
| --- | --- |
| R1 | Support exactly `en` and `zh-CN`; unknown cookie/header values fall back to `en` without an error. |
| R2 | Persist the choice in cookie `NEXT_LOCALE` (`path=/`, `SameSite=Lax`, 1 year) via a Server Action; never change the current path. Apply `revalidatePath('/', 'layout')` and refresh the client provider. |
| R3 | Integrate `next-intl` 4.16.3 with `createNextIntlPlugin`, `i18n/request.ts`, and `NextIntlClientProvider` in the root layout; render `<html lang={locale}>`. No next-intl middleware (the auth gate owns `proxy.ts`). |
| R4 | Catalogs are per-namespace TypeScript modules under `i18n/messages/{en,zh-CN}/`, merged before `getRequestConfig`. `en` is the source of truth; `zh-CN` modules are typed against it so missing keys fail `tsc`. Keys are semantic and stable (not English text). |
| R5 | Replace all in-scope UI strings with `useTranslations`/`getTranslations`/`t.rich`, including attribute-only strings and config tables (`enums/connection.ts`, `SettingsNav`, `NavRail`, tree labels). No sentence built by concatenating translated fragments. |
| R6 | Replace static localized `metadata` with `generateMetadata` reading the request locale. |
| R7 | Dates use the active locale (dayjs `zh-cn` for `MMM` tokens; numeric formats unchanged); numbers/percent/currency use the active locale in `scale.ts`, search counts, and tables. |
| R8 | Add CJK fallbacks after `system-ui` in `--font-sans` so Chinese text does not fall back to an arbitrary serif. |
| R9 | Client API calls send `Accept-Language: <locale>` from `api/requests.ts`; server-side proxy routes forward the incoming header (`auth/proxy-backend.ts`, chat routes, semantic-compilation route). Server-side RSC reads without a request locale fall back to `en`. |
| R10 | FastAPI error contract: keep `detail` exactly as today (English) and add `message` only when a Chinese translation exists. English responses stay byte-identical. Translate authored static/f-string details; leave `str(exc)` pass-throughs unchanged. `useChat` keeps detecting the 409 by `detail`/status, not by translated text. |
| R11 | Chat language plumbing: `ChatRequest.language` → `PrewarmedWorker.submit()` tuple → `agent_payload` → `AgentRequest.language`; the worker subprocess must not rely on request-scoped context. |
| R12 | Backend labels/thoughts/fallbacks use the chat language: `NODE_LABELS`, `_tool_thought`, `_build_thoughts_summary`, `SQLUnconstructableAgent`, and both stream-failure prefixes. |
| R13 | AI answers follow the chat language: append a language directive to the ReAct/no-SQL/predict system prompts and change the `submit.response` description from "plain-English" to "plain-language"; instruct the model to preserve SQL, identifiers, and numbers. |
| R14 | Next route handler `error` strings are translated per request with `getTranslations('ApiErrors')`; Better Auth internals (`app/api/auth/**`) are excluded. |
| R15 | Add a reproducible coverage check that fails on un-allowlisted user-visible literals, plus backend tests for locale negotiation/translation and frontend execution of lint, type-check, build, and the existing Vitest file. |
| R16 | Add next-intl to `THIRD_PARTY_NOTICES.md` with version and MIT license. |

## Acceptance criteria

- [ ] AC1: `curl -H 'Accept-Language: zh-CN' /login` returns `<html lang="zh-CN">` and Chinese sign-in copy; `Accept-Language: en` or no header returns English.
- [ ] AC2: The account menu switches between English and 中文 in place, keeps the current path, sets `NEXT_LOCALE`, and the whole page (server and client components) re-renders without a hard reload.
- [ ] AC3: With `NEXT_LOCALE=en`, visible copy and `aria-label`s are identical to today's English, and English API/backend responses are unchanged.
- [ ] AC4: The coverage check reports no un-allowlisted UI literals; a manual pass over Chat, Discovery, Glossary, Analysis, Exploration, Data, Analytics, and every Settings page finds no English UI copy except allowlisted proper nouns/identifiers in `zh-CN`.
- [ ] AC5: `aria-label`, `placeholder`, `title`, and `alt` strings (chat input, global search, modals, empty states) are localized in both locales.
- [ ] AC6: Browser tab titles are localized (e.g. Settings → 设置) without losing the `Auto Ontology - %s` template.
- [ ] AC7: `zh-CN` date cells show Chinese months, and chart/search numeric formatting follows the locale; `en` output is unchanged.
- [ ] AC8: A `zh-CN` request that triggers an authored backend error (e.g. missing Tag name, unknown Tag id, connection-test failure) shows Chinese; `detail` stays English; the "conversation in progress" and "semantic layer missing" 409 paths still work in both locales.
- [ ] AC9: A `zh-CN` chat run shows Chinese step labels and thinking text and prose in Simplified Chinese, with SQL and identifiers untouched; an `en` run is unchanged; reloading history keeps the original language.
- [ ] AC10: A malformed/unknown `NEXT_LOCALE` is ignored (the request falls through to `Accept-Language`, then `en`); a malformed/unsupported `Accept-Language` yields `en`. Neither crashes nor logs an error.
- [ ] AC11: `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm build`, and `pnpm exec vitest run` pass in `frontend/`; targeted backend tests for chat/i18n pass (or the environment blocker is reported with the command attempted).
- [ ] AC12: English text in `zh-CN` is limited to an explicit allowlist (brand names, SQL keywords, connector proper nouns) checked into the coverage script.

## Key decisions

| Decision | Choice | Why |
| --- | --- | --- |
| Library | `next-intl` 4.16.3 | ICU messages, typed keys, RSC/route-handler support, no URL routing requirement. |
| Locale transport | `NEXT_LOCALE` cookie, no URL prefix | App is session-gated and dynamic; avoids breaking existing links, OAuth callbacks, and MCP discovery paths. |
| Default | `Accept-Language` → `en` | First visit matches the browser; explicit switch always wins. |
| Catalogs | Per-namespace TS modules | Parallel edits, compile-time parity between `en` and `zh-CN`, no single 1000-key JSON. |
| Backend errors | Keep `detail`, add optional `message` | Zero breakage for tests, API clients, and the existing 409 string match; translation is additive. |
| Backend locale source | `Accept-Language` header for errors; explicit `language` field for chat | The chat worker is a subprocess, so request context cannot be relied on. |
| Answer language | Selected UI locale | User chose full scope: answers follow the switcher, not the question's language. |
| History | No retranslation | Persisted prose is what the user saw when it was generated. |

## Risks

- **Coverage drift**: ~298 UI literals + 220 config labels + 146 route errors + 74 backend messages. Mitigation: coverage script, slice-by-slice catalogs, allowlist reviewed once.
- **Hydration mismatch**: locale-dependent markup must render from the same request locale on server and client. Never read `navigator.language` in render; read the cookie/`useLocale()`.
- **RSC payload growth**: the selected catalog is serialized on full loads. Estimated 60–80 KB uncompressed, cached across client navigations; acceptable. Split namespaces only if measured otherwise.
- **Translation quality**: Simplified Chinese introduced by this change needs review; keep SQL/identifiers/brand names untranslated.
- **Backend regex catalog**: dynamic f-string translations can silently stop matching if source text changes. Mitigation: one pattern per authored message, unit tests, English fallback.
- **Environment**: no `.env`, Postgres, `uv`, or `node_modules` locally today. Full authenticated visual proof may require starting the compose stack; report any check that cannot run.

## Open questions

None blocking.
