# next-intl 4.16.3 — integration notes for this repo

Verified against the npm metadata (2026-12-03) and the current App Router
"without i18n routing" guide (https://next-intl.dev/docs/getting-started/app-router).

## Compatibility

- `next-intl@4.16.3` declares `next ^12 || ^13 || ^14 || ^15 || ^16` and
  `react >=19.0.0`; repo is Next 16.4.6 / React 19.2.4 → supported.
- License MIT. Must be added to `THIRD_PARTY_NOTICES.md` under
  "Frontend (Node.js — frontend/package.json) / Runtime dependencies".

## Setup used here (no locale-prefixed routes)

```
frontend/
  i18n/
    config.ts        # locales, default, cookie name, Accept-Language match
    request.ts       # getRequestConfig: cookie -> Accept-Language -> en
    actions.ts       # 'use server' setLocale()
    messages/en/*.ts # per-namespace catalogs, merged by messages/en/index.ts
    messages/zh-CN/*
  next.config.ts     # createNextIntlPlugin('./i18n/request.ts')
  app/layout.tsx     # getLocale() -> <html lang>; NextIntlClientProvider
  types/next-intl.d.ts
```

- `NextIntlClientProvider` rendered in a Server Component inherits the request
  messages without props (documented in the current guide); no need to pass
  messages explicitly from the layout.
- Server Components: `await getTranslations('Chat')`.
- Client Components: `useTranslations('Chat')`.
- Route Handlers: `await getTranslations('ApiErrors')` (request config reads
  cookies/headers per request).
- `generateMetadata` / `getTranslations` is the metadata path; static
  `export const metadata` must become `generateMetadata` where titles are
  localized.
- Locale without routing: `getRequestConfig(async () => ({locale, messages}))`
  where locale comes from `await cookies()` and `await headers()`.
- Switching: Server Action sets the cookie (cookies may only be written there
  or in a Route Handler), then `router.refresh()` so Server Components and the
  client provider re-render. `revalidatePath('/', 'layout')` inside the action
  covers the router cache.
- Type augmentation (v4): `declare module 'next-intl' { interface AppConfig {
  Locale: ...; Messages: typeof en } }` in a `.d.ts` included by tsconfig.
- Messages support ICU plurals/select and `t.rich` for embedded JSX; use
  `{name}` interpolation. Catalog values are plain `string` (no `as const`) so
  the `zh-CN` catalogs can be typed as `typeof enNamespace` and fail the build
  when a key is missing.

## Why TS catalogs instead of one big JSON

- Parallel implementation slices edit disjoint files (`common.ts`, `chat.ts`,
  `settings.ts`, …) instead of one shared JSON blob.
- `typeof en` gives compile-time key checking for `zh-CN`.
- next-intl accepts any object as `messages`; JSON is not required.
- Cost: both locale modules are in the server module graph; only the selected
  locale object is serialized into the RSC payload. Catalogs are server-only
  (client components never import them directly).

## Things this repo must not do

- Do not add next-intl middleware: `frontend/proxy.ts` already owns the auth
  gate. No `[locale]` segment, so no middleware is needed.
- Do not use `next-intl/navigation` helpers; all links stay `next/link`.
- Do not put the locale in the URL; the switcher keeps the current path.