# Implement — validate `AUTO_ONTOLOGY_MCP_PUBLIC_URL` at deploy and boot

Order matters only in that the reader change lands before the docs; the chart
change is independent.

## 1. `frontend/lib/mcp.ts` (the single reader)

- Add `requireAbsoluteHttpUrl(name, value)` above `readMcpPublicUrl`: `new URL`,
  accept only `http:`/`https:`, otherwise throw an `Error` whose message names
  `AUTO_ONTOLOGY_MCP_PUBLIC_URL`, the Helm value `mcpPublicUrl`, and the offending
  string (`JSON.stringify` so whitespace is visible), and says tokens are
  audience-bound to `{origin}/mcp`.
- `readMcpPublicUrl`: `process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL?.trim()` then
  strip trailing slashes; validate when non-empty; keep the build-phase
  placeholder for the unset case only.
- Do not change `McpEndpoint`, `MCP_*` constants, or any consumer.

## 2. `frontend/lib/mcp.test.ts`

Add/extend cases (keep the existing trailer-slash and default cases):

- throws for `mcp.example.com` — message contains the variable name and the value.
- throws for `ftp://mcp.example.com`.
- `'   '` is unset (`configured: false`, default URL).
- `' https://mcp.example.com/ '` → `{url: 'https://mcp.example.com/mcp', configured: true}`.

Restore the previous env value in `finally` in every case, as the file already does.

## 3. `helm/auto-ontology/templates/_helpers.tpl`

Append the `auto-ontology.mcpPublicUrl` template from `design.md`: `with` over
`.Values.mcpPublicUrl`, `regexMatch "^https?://[^/\\s]+"`, `fail` with the
operator-facing message, then the two env lines.

## 4. `helm/auto-ontology/templates/frontend.yaml`

Replace

```gotemplate
            {{- if .Values.mcpPublicUrl }}
            # Public MCP origin. Better Auth binds tokens to its /mcp endpoint.
            - name: AUTO_ONTOLOGY_MCP_PUBLIC_URL
              value: {{ .Values.mcpPublicUrl | quote }}
            {{- end }}
```

with

```gotemplate
            {{- with include "auto-ontology.mcpPublicUrl" . }}
            {{ . | nindent 12 }}
            {{- end }}
```

## 5. `helm/auto-ontology/values.yaml`

Reword the `mcpPublicUrl` comment: it must be an absolute `http(s)` URL; empty
means unset (frontend falls back to `http://localhost:3003`); Helm refuses
anything else.

## 6. `docs/mcp.md`

In the configuration table row for `AUTO_ONTOLOGY_MCP_PUBLIC_URL`, state that it
must be an absolute `http(s)` URL and that a malformed value now fails
`helm template` / the frontend's boot instead of 500ing every route.

## 7. Checks

```bash
cd frontend
npx tsc --noEmit -p tsconfig.json
npx eslint lib/mcp.ts lib/mcp.test.ts
npx prettier --check lib/mcp.ts lib/mcp.test.ts
npx vitest run lib/mcp.test.ts

cd ..
helm template t helm/auto-ontology --set adminEmail=a@b.c --set adminPassword=x \
  --set mcpPublicUrl=mcp.example.com        # must fail, message names mcpPublicUrl
helm template t helm/auto-ontology --set adminEmail=a@b.c --set adminPassword=x \
  --set mcpPublicUrl=                      # must render no AUTO_ONTOLOGY_MCP_PUBLIC_URL
helm template t helm/auto-ontology --set adminEmail=a@b.c --set adminPassword=x \
  | grep -A1 AUTO_ONTOLOGY_MCP_PUBLIC_URL  # default renders
```

Then the boot proof: `next build`, `next start` on a spare port with
`AUTO_ONTOLOGY_MCP_PUBLIC_URL=not-a-url`, `curl /api/health`, and confirm the log
shows the new message rather than `MCP resource must be an absolute URL`. Stop the
server afterwards; leave the dev server on :3000 alone.