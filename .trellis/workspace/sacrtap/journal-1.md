# Journal - sacrtap (Part 1)

> AI development session journal
> Started: 2026-12-03

---



## Session 1: Chinese/English language switching
<!-- trellis-session: v=2 fp=d3884b1a4346a754 -->

**Date**: 2026-12-04
**Task**: Chinese/English language switching
**Branch**: `main`

### Summary

Implemented next-intl based zh-CN/en switching across the frontend, backend chat labels/errors/answer language, and API route errors. All checks green.

### Main Changes

- Added i18n config/request/actions, typed en+zh-CN catalogs, LocaleSwitcher, locale-aware dates/numbers/metadata, API Accept-Language propagation, backend translation catalog and HTTP message field, chat language plumbing and prompt directive, coverage script.

### Git Commits

| Hash | Message |
|------|---------|
| `e20bf76d0c` | feat(i18n): add English/Chinese language switching |

### Testing

- [OK] frontend: prettier, tsc, lint, lint:i18n, vitest (18), build; backend: 862 + 289 pytest passed, ruff clean; manual zh/en smoke in production build.

### Status

[OK] **Completed**


## Session 2: Local Podman deployment, i18n verification, and push
<!-- trellis-session: v=2 fp=abe73d9b8fb84db5 -->

**Date**: 2026-12-04
**Task**: Local Podman deployment, i18n verification, and push
**Branch**: `main`

### Summary

Deployed the working tree to local Podman with the existing database preserved, verified zh/en UI, API errors, locale negotiation, and MCP, fixed two locale-negotiation mismatches, and pushed all commits to origin.

### Main Changes

- Added deploy/podman/docker-compose.local.yml to run locally built backend, frontend, and MCP images; kept the existing Postgres volume and verified all migrations exited 0.
- Fixed frontend/backend locale negotiation: zh-TW/zh-Hant now consistently fall back to English; zh-Hans-* is accepted on both sides; q=0 and malformed weights align.
- Verified all Chat, Discovery, glossary, Analysis, Exploration, Data, Analytics, and Settings pages in Chinese; page titles, dates, aria labels, placeholders, API errors, and auth screens localized.

### Git Commits

| Hash | Message |
|------|---------|
| `d5a33e8c` | chore: add Trellis workspace and local deployment config |
| `0ae96e33` | fix(i18n): align locale negotiation across frontend and backend |
| `ff0e20ef` | chore(deploy): add local Podman image override |

### Testing

- [OK] frontend: vitest i18n/config (5 passed), tsc --noEmit, eslint, check-i18n coverage, production build.
- [OK] backend: pytest test_i18n (33), test_i18n_handler + chat language (17), ruff clean.
- [OK] Podman: all services healthy, one-shot migrations exit 0, /api/health/live 200, OAuth discovery 200, MCP 401 (alive); 2 users and 10 sessions preserved.
- [OK] Browser: zh/en switch in place, refresh persistence, cookie precedence, API 400/409 localized messages, English responses unchanged.

### Status

[OK] **Completed**

### Next Steps

- Configure a data source and compile a semantic layer, then verify AC9 chat answer language end to end.


## Session 3: Model configuration in Settings
<!-- trellis-session: v=2 fp=c0549a74ea81be09 -->

**Date**: 2026-12-04
**Task**: Model configuration in Settings
**Branch**: `main`

### Summary

Added an admin-only Settings > Model Configuration page: custom providers (base URL, API key, chat/embed/rerank parameters) with server-side connection tests, per-role assignment of REASONING/NON_REASONING/EMBED/RERANK over the env fallback chain, and hot reload via a 5 s TTL cache in auto_ontology/infra/model_settings.py. Keys never leave the server (api_key_set + hint); EMBED assignments must probe 2048 dimensions. Verified end to end on the deployed Podman stack: /settings/models renders, PUT/GET round-trip, test probe returns 404->200 after the .dockerignore fix, hot reload reflected without restart.

### Git Commits

| Hash | Message |
|------|---------|
| `90d87396` | feat(model-config): runtime model providers, role mapping, and hot reload |

### Status

[OK] **Completed**
