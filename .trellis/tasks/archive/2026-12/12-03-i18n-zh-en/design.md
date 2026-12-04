# Design — Chinese/English language switching

## Architecture at a glance

```mermaid
flowchart LR
  subgraph Browser
    C[Cookie NEXT_LOCALE]
    UI[Client Components]
    AX[api/requests.ts]
  end
  subgraph Next Server
    P[proxy.ts auth gate]
    L[Root layout]
    RC[i18n/request.ts]
    RH[Route handlers /api/**]
    RQ[React Query prefetch]
  end
  subgraph Python
    API[FastAPI routers]
    EH[i18n error handler]
    W[Chat worker subprocess]
    AG[Agent prompts]
  end
  C --> P --> L
  L --> RC
  RC -->|locale + messages| UI
  UI --> AX --> RH -->|Accept-Language| API
  RQ -->|Accept-Language| API
  API --> EH
  RH -->|language field| API
  API --> W --> AG
```

## Frontend

### Modules

```
frontend/
  i18n/
    config.ts               # Locale type, LOCALES, DEFAULT, COOKIE, matchLocale()
    request.ts              # getRequestConfig: cookie -> Accept-Language -> en
    actions.ts              # 'use server' setLocale(locale)
    messages/
      en/index.ts           # merges area modules, namespaced
      en/{common,chat,discovery,terms,exploration,data,analysis,analytics,settings,auth,apiErrors,metadata}.ts
      zh-CN/index.ts + same area modules
  types/next-intl.d.ts      # AppConfig augmentation (Locale, Messages = typeof en)
  common/LocaleSwitcher.tsx # two variants: menu item + compact public-screen toggle
  scripts/check-i18n.ts     # ts-morph coverage check
```

`i18n/config.ts`:

```ts
export const LOCALES = ['en', 'zh-CN'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';
export const LOCALE_COOKIE = 'NEXT_LOCALE';
export const isLocale = (v: string | undefined): v is Locale => ...
export const matchLocale = (acceptLanguage: string | null): Locale =>
  // q-ordered, `zh*` -> 'zh-CN', `en*` -> 'en', else DEFAULT
```

Catalog convention:

- `en/chat.ts` exports one object keyed by the namespace segment, e.g.
  `{ Chat: { input: { placeholder: 'Ask a Question…' }, … } }`.
- `zh-CN/chat.ts` is annotated `satisfies typeof enChat` so a missing or extra
  key fails `tsc`.
- Values are plain `string` (no `as const`) and may use ICU `{param}`,
  `plural`, `select`, and `t.rich` tags.
- Keys are semantic (`chat.input.placeholder`), never English text.
- One file per implementation slice prevents parallel edits to a single blob.

`i18n/request.ts`:

```ts
export default getRequestConfig(async () => {
  const cookie = (await cookies()).get(LOCALE_COOKIE)?.value;
  const locale = isLocale(cookie)
    ? cookie
    : matchLocale((await headers()).get('accept-language'));
  return { locale, messages: messages[locale] };
});
```

Root layout:

```tsx
const locale = await getLocale();
<html lang={locale} …>
  …
  <NextIntlClientProvider>{children}</NextIntlClientProvider>
```

- The provider is rendered in a Server Component, so it inherits the request
  messages (next-intl 4 behavior). Server Components use `await
  getTranslations()`; client components use `useTranslations()`.
- `prefetchSharedData()` keeps working; its three query factories take the
  locale explicitly (below).

### Locale switching

```mermaid
sequenceDiagram
  participant U as User
  participant M as LocaleSwitcher (client)
  participant A as setLocale server action
  participant R as Next router
  U->>M: choose 中文
  M->>A: setLocale('zh-CN')
  A->>A: cookies().set(NEXT_LOCALE, 'zh-CN')
  A->>A: revalidatePath('/', 'layout')
  M->>R: router.refresh()
  R->>R: re-render RSC tree with new request config
  R-->>U: same path, Chinese UI
```

- No `[locale]` segment, no next-intl middleware. `proxy.ts` remains the only
  middleware and its auth behavior is untouched.
- Placement: an item in `common/UserMenu.tsx` (label shows the *other*
  language: "中文" while English, "English" while Chinese) and a compact
  toggle on `/login`, `/invite/[token]`, and `/oauth/consent`, which render
  without the app chrome.

### API locale propagation

`api/requests.ts`:

- Request interceptor sets `Accept-Language` on every call.
- Browser value: `NEXT_LOCALE` cookie, else `document.documentElement.lang`,
  else `en`.
- Server value: explicit `locale` argument accepted by `requests.*` (new
  optional last parameter). Without it, `en`.
- Only the server-rendered prefetches pass it:
  `tagQueries.vocabulary(locale)`, `zoneQueries.list(userId, locale)`,
  `connectionQueries.list(locale)` from `app/layout.tsx`; also
  `app/settings/semantic-compilation/page.tsx` if it reads the API server-side.
  Client callers omit it and rely on the cookie.
- `extractServerMessage()` becomes `message` → `detail` → `error` → axios
  message, so the backend's localized `message` wins while `detail` stays the
  stable English code.

Next proxies forward the header:

- `auth/proxy-backend.ts` copies incoming `accept-language` (default `en`).
- `app/api/chat/completions`, `watch`, `cancel`, and
  `app/api/configurations/semantic-compilation` add it to their upstream
  fetch headers.

### Strings, attributes, config tables

- All UI copy, `aria-label`, `placeholder`, `title`, `alt`, empty-state
  titles, and toast titles go through the catalog.
- Config tables that currently hold English (`enums/connection.ts`
  `CONNECTION_FIELDS`, `SettingsNav`, `NavRail`, `lib/data/tree-focus-page.ts`)
  keep stable keys and resolve labels at render time:
  - connection fields: `labelKey`/`hintKey`/`placeholderKey` (or `key`-based
    message lookup) resolved by the two render sites;
  - nav items: `labelKey` resolved in `SettingsNav`/`NavRail`.
- Enum values (`'certified'`, `'databricks'`) stay machine values; display
  labels live in messages keyed by value.
- Lists, counts, and interpolated sentences use ICU plural/select, never
  concatenated fragments.

### Metadata and formatting

- `export const metadata` with localized titles becomes
  `generateMetadata` + `getTranslations('Metadata')`; the root template
  `Auto Ontology - %s` is preserved.
- `common/date.ts`: `formatDate(value, format, locale)` loads `dayjs/locale/zh-cn`
  and calls `.locale()`. A `useFormatDate()` hook (`useLocale()`) replaces the
  20 direct imports so call sites stay one-liners; numeric formats
  (`YYYYMMDD-HHmm`) are unaffected.
- `components/ResultChart/scale.ts`: functions take a locale (from
  `useLocale()` at the chart components) for axis numbers, percentages, and
  USD currency; `GlobalSearchTabs` uses the locale for counts.
- `app/globals.css`: append `'PingFang SC', 'Microsoft YaHei',
  'Noto Sans CJK SC'` after `system-ui` in `--font-sans`.

## Backend

### Locale for errors

New `auto_ontology/i18n.py` (shared, no server imports):

- `supported_locale(value)`, `locale_from_header(header)`.
- `tr(en_text, locale, **params)` → English `str.format` behavior for `en`,
  catalog lookup for `zh-CN`; returns the English text on any miss.
- Catalog: exact strings for the 32 static details, compiled regex patterns
  for the 42 authored f-strings (e.g.
  `^Tag (?P<tag_id>.+) not found$` → `标签 {tag_id} 不存在`).
- 46 `str(exc)` pass-throughs are intentionally not translated.

`auto_ontology/server/i18n.py` installs a Starlette HTTP exception handler in
`server/__main__.py`:

```jsonc
// en (unchanged, byte-identical)
{"detail": "Tag name is required"}

// zh-CN (additive)
{"detail": "Tag name is required", "message": "标签名称不能为空"}
```

- `detail` is never changed, so existing tests, API clients, and
  `useChat`'s 409 match keep working.
- `message` appears only when a translation exists and the request asks for
  `zh-CN`.
- Tests that build a bare `FastAPI()` app call the installer explicitly.

### Language for chat

- `ChatRequest.language: Literal['en','zh-CN'] | None` (normalized, default
  `en`).
- Plumbed through `_Slot.language` → `PrewarmedWorker.submit(..., language)` →
  the multiprocessing tuple → `_worker_loop` → `agent_payload['language']` →
  `AgentRequest.language`. The worker is a subprocess, so this is the only
  reliable channel; ContextVars do not cross it.
- `_build_state` puts `language` in the agent state.

Localized backend text:

| Producer | Change |
| --- | --- |
| `node_labels.py` | keep `NODE_LABELS` (en); add `NODE_LABELS_ZH` and `node_label(name, language)`; router uses `slot.language` |
| `main._build_thoughts_summary` | takes `language`; uses `node_label` |
| `react/agent._tool_thought` | takes `language`; strings in the catalog (`Searching for: …` → `正在检索：…`) |
| `agents/sql_unconstructable.py` | default answer text from the catalog |
| `router._pump` / `main.stream_agent_response` | failure prefixes localized |

AI answer directive (R13):

- `prompts.system_prompt_for(..., language)` and
  `no_sql_system_prompt(..., language)` append
  `LANGUAGE_DIRECTIVES[language]`, e.g. "Write the `response` field and any
  prose to the user in Simplified Chinese. Keep SQL, identifiers, table and
  column names, literal values, and numbers exactly as they are."
- `PREDICT_SYSTEM_PROMPT` gets the same directive.
- `submit.response` description changes from "plain-English sentences" to
  "plain-language sentences".
- `run_episode`/`ToolContext` carry `language` from the agent state.
- SQL generation prompts themselves are not translated; only the answer
  directive is added, so retrieval quality and English behavior are unchanged.

### Persistence

- Only assistant `response` + `sql_code` are persisted
  (`server/chat/router.py:401-439`); labels/thoughts are not. History therefore
  keeps its production language and needs no migration.
- No schema change; no Prisma change.

## Compatibility

- Unknown/missing cookie and header → `en`; old clients that send no
  `language`/`Accept-Language` get today's English.
- English UI text and English API bodies stay identical, so snapshots,
  tests, MCP clients, and API consumers are unaffected.
- `detail` remains English; only additive `message` for `zh-CN`.
- Cookie-based locale means all existing URLs, OAuth callbacks, invitation
  links, and MCP discovery paths are unchanged.

## Performance

- Both locale catalog modules exist in the server graph; only the selected
  object is serialized to the client provider. Estimated 60–80 KB
  uncompressed per full load, reused across client navigations.
- Backend translation compiles regexes once at import; per-error work is one
  match.
- No extra network request for switching: one Server Action round trip.
- No duplicate string lookups in hot paths; catalogs are plain objects.

## Rollback

- Force `DEFAULT_LOCALE = 'en'` and drop the switcher; catalogs become dead
  weight only.
- Delete the `NEXT_LOCALE` cookie to reset users.
- Backend `language` is optional and `message` is additive, so reverting the
  frontend alone is safe.
- The exception handler can be unregistered independently of chat changes.

## Test strategy

- Frontend: `matchLocale` unit tests (q-values, `zh`, `en-US`, garbage),
  `formatDate` zh/en, coverage script self-test/failure output,
  `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm build`,
  `pnpm exec vitest run`.
- Backend: locale resolution, exact + regex translation, handler body shape
  (en unchanged, zh adds `message`), `node_label`/`_tool_thought` language,
  and the worker tuple carrying `language`.
- Manual: login page in both locales; authenticated chat run in `zh-CN` with
  an English question to confirm answer language, preserved SQL, and step
  labels; 409 resume behavior in both locales.