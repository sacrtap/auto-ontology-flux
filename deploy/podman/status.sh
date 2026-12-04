#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
# All rights reserved.
# SPDX-License-Identifier: Apache-2.0
#
# Report container state, one-shot exit codes, and the HTTP surfaces that
# matter. Exit status is non-zero when a required surface is down.
set -uo pipefail
cd "$(dirname "$0")"

env_get() { sed -n "s/^$1=//p" .env 2>/dev/null | head -1; }
UI_PORT=$(env_get AO_UI_INTERNAL_PORT)
BACKEND_PORT=$(env_get AO_BACKEND_PORT)
UI_PORT=${UI_PORT:-13010}
BACKEND_PORT=${BACKEND_PORT:-13001}
# Public HTTPS origin and the MCP path on it (Caddy); local CA, hence -k.
APP_URL=$(env_get APP_URL)
APP_URL=${APP_URL:-https://localhost}
APP_URL=${APP_URL%/}
MCP_URL=${APP_URL}/mcp

echo "== containers"
podman compose ps --all 2>/dev/null | tail -n +2

echo "== one-shot exit codes"
for container in ao-pg-wait ao-migrate ao-frontend-migrate ao-ca-export ao-backend-wait; do
	printf '  %-22s %s\n' "$container" \
		"$(podman inspect --format '{{.State.Status}}/{{.State.ExitCode}}' "$container" 2>/dev/null || echo missing)"
done

check() { # url expected label [extra curl args...]
	local url=$1 expected=$2 label=$3
	shift 3
	code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$@" "$url") || code=000
	printf '  %-28s %s (%s)\n' "$label" "$code" "$url"
	[ "$code" = "$expected" ]
}

echo "== http"
failed=0
check "http://127.0.0.1:${BACKEND_PORT}/api/health/live" 200 "backend liveness" || failed=1
check "${APP_URL}/.well-known/oauth-authorization-server" 200 "OAuth discovery" -k || failed=1
# `/` redirects unauthenticated callers to the login page.
check "${APP_URL}/" 200 "UI (follows redirect)" -L -k || failed=1
check "${MCP_URL}" 401 "MCP endpoint (401 = alive)" -k || failed=1

exit "$failed"