# Design — validate `AUTO_ONTOLOGY_MCP_PUBLIC_URL` at deploy and boot

## Layer map

```
helm/auto-ontology/values.yaml        mcpPublicUrl: "http://localhost:3003"
        │  (new) regexMatch + fail
        ▼
templates/_helpers.tpl                "auto-ontology.mcpPublicUrl"  (validate + emit env block)
        │
        ▼
templates/frontend.yaml               env AUTO_ONTOLOGY_MCP_PUBLIC_URL
        │
        ▼
frontend/lib/mcp.ts                   readMcpPublicUrl()  (new) trim + absolute http(s) check
        │
        ├── frontend/auth/auth.ts     resource: readMcpEndpoint().url   (token audience)
        └── app/settings/mcp/page.tsx endpoint shown to copy
```

Two guards, deliberately at different layers: the chart refuses to produce a
manifest that cannot work (the operator still has `helm install` output in front
of them), and the reader refuses to hand `better-auth` an unusable audience (a
`docker compose` or `kubectl set env` deployment never passes through Helm).
The reader stays the only place the env var is interpreted, so the settings page
and the token audience cannot drift.

## Helm

`templates/_helpers.tpl` gains one named template that both validates and emits
the env fragment, because an include that only validated would leave the value
line duplicated:

```gotemplate
{{/*
Public MCP origin, without the `/mcp` suffix. Better Auth parses it to bind
OAuth tokens' audience and rejects anything that is not an absolute URL at
request time — which 500s every route, the readiness probe included. Fail the
render instead, while the operator is still looking at helm output.
*/}}
{{- define "auto-ontology.mcpPublicUrl" -}}
{{- with .Values.mcpPublicUrl }}
{{- if not (regexMatch `^https?://[^/\s]+` .) }}
{{- fail (printf "mcpPublicUrl %q is not an absolute http(s) URL. Set it to the origin clients reach, for example https://mcp.example.com (the frontend binds OAuth tokens to its /mcp endpoint)." .) }}
{{- end }}
- name: AUTO_ONTOLOGY_MCP_PUBLIC_URL
  value: {{ . | quote }}
{{- end }}
{{- end -}}
```

`templates/frontend.yaml` replaces its inline block with

```gotemplate
            {{- with include "auto-ontology.mcpPublicUrl" . }}
            {{ . | nindent 12 }}
            {{- end }}
```

`with` on the include's result keeps the "empty means unset" behaviour: an empty
`mcpPublicUrl` must not render `AUTO_ONTOLOGY_MCP_PUBLIC_URL=""`, which the
frontend would read as configured-but-empty (it trims to unset today, but the
chart should not rely on that).

Why `regexMatch` and not `urlParse` (sprig's `urlParse` exists but returns a
zero-ish map without an error): the regex is readable in the template and
rejects the real typos — missing scheme, `ftp://`, `localhost:3003` with no
scheme, embedded spaces/newlines. It is intentionally a *shape* check, not a
reachability check; `https://mcp.example.com/nested/path` is rejected by
`[^/\s]+` only for the authority part — the trailing path stays allowed since
`regexMatch` is unanchored at the end.

Comment in `values.yaml` states the requirement next to the value, so a reader
does not have to find the template to learn it.

## Frontend

`frontend/lib/mcp.ts` keeps its exports and return shape; the change is inside
`readMcpPublicUrl`:

```ts
const requireAbsoluteHttpUrl = (name: string, value: string): string => {
	let parsed: URL;
	try {
		parsed = new URL(value);
	} catch {
		parsed = null as never;
	}
	if (!parsed || (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')) {
		throw new Error(
			`${name} must be an absolute http(s) URL (Helm: mcpPublicUrl), got ${JSON.stringify(value)}. ` +
				'Set it to the origin clients reach, for example https://mcp.example.com: OAuth tokens are ' +
				`audience-bound to that origin's ${MCP_ENDPOINT_PATH}.`,
		);
	}
	return value;
};

export const readMcpPublicUrl = (): string | null => {
	const raw = process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL?.trim().replace(/\/+$/, '');
	if (raw) return requireAbsoluteHttpUrl('AUTO_ONTOLOGY_MCP_PUBLIC_URL', raw);
	if (process.env.NEXT_PHASE === 'phase-production-build') return BUILD_PHASE_MCP_PUBLIC_URL;
	return null;
};
```

Decisions:

- **Throw, not fall back.** A fallback would mint tokens with an audience no
  client dials, turning a loud misconfiguration into a quiet "MCP never works".
- **Validate on every read, including `next build`.** An invalid value at build
  time should fail the build rather than be baked into a server bundle that
  fails later; the build-phase placeholder is only produced when the value is
  unset, so a clean build is unaffected.
- **Trim first.** `" https://mcp.example.com "` currently reaches `new URL` with
  a leading space and throws inside `better-auth`; trimming matches the Python
  reader and makes the chart's `quote` round-trip harmless.
- **Keep `valid` out of the page.** Now that the reader refuses unusable values,
  the page has exactly two states (configured, or default + warning) and the
  branch removed in `12-04-mcp-integration-settings` stays removed.
- Plain `Error`, not a custom class: the only consumer is a boot-time throw that
  should surface as-is; nothing catches it.

## Failure surface after the change

| input | helm template | frontend |
|---|---|---|
| unset / `""` | renders no env entry | local default, settings page warns |
| `http://localhost:3003` | renders | fine |
| `https://mcp.example.com` | renders | fine |
| `mcp.example.com` | **fails render** | throws naming the variable |
| `ftp://mcp.example.com` | **fails render** | throws |
| `"  https://mcp.example.com/  "` | renders (quoted verbatim) | trimmed, fine |

## Verification

- `helm template` matrix above (local `helm` 3.16.4, no cluster).
- `vitest run lib/mcp.test.ts` for the reader matrix.
- `next start` on a spare port with `AUTO_ONTOLOGY_MCP_PUBLIC_URL=not-a-url`:
  the log line must be the new message.
- Chart cannot be unit-tested here beyond `helm template`; the repo has no chart
  test harness (`helm/auto-ontology/templates/tests` is absent).
