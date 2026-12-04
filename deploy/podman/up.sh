#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
# All rights reserved.
# SPDX-License-Identifier: Apache-2.0
#
# Bring the Auto Ontology stack up under rootless Podman.
#
# Ordering is expressed in docker-compose.yml with one-shot gate services
# (`pg-wait`, `backend-wait`) plus `condition: service_completed_successfully`,
# because rootless Podman never runs image HEALTHCHECKs on its own. Compose
# therefore already refuses to start the app behind a failed migration.
set -euo pipefail
cd "$(dirname "$0")"

env_get() {
	sed -n "s/^$1=//p" .env 2>/dev/null | head -1
}

if [ ! -f .env ]; then
	echo "ERROR: deploy/podman/.env is missing. Copy env.example and fill it in:" >&2
	echo "  cp env.example .env && chmod 600 .env" >&2
	exit 1
fi
chmod 600 .env

warn_placeholder() {
	local value
	value=$(env_get "$1")
	case "$value" in
	"" | change-me* | nvapi-REPLACE_ME | nvapi-your-api-key-here)
		echo "WARN: $1 is unset or still a placeholder — $2" >&2
		;;
	esac
}
warn_placeholder AUTH_SECRET "every page will fail with a Better Auth default-secret error"
warn_placeholder AUTO_ONTOLOGY_ADMIN_PASSWORD "no admin can sign in"
warn_placeholder DEFAULT_MODELS_API_KEY "chat, ingestion and semantic compilation will fail"

UI_PORT=$(env_get AO_UI_INTERNAL_PORT)
BACKEND_PORT=$(env_get AO_BACKEND_PORT)
POSTGRES_PORT=$(env_get AO_POSTGRES_PORT)
UI_PORT=${UI_PORT:-13010}
BACKEND_PORT=${BACKEND_PORT:-13001}
POSTGRES_PORT=${POSTGRES_PORT:-15432}
# The single public origin (Caddy): Better Auth pins sessions, CSRF checks and
# the MCP audience to it. Plain HTTP, so nothing here needs a CA.
APP_URL=$(env_get APP_URL)
APP_URL=${APP_URL:-http://localhost}
APP_URL=${APP_URL%/}

# Local images are opt-in through docker-compose.local.yml. Defaulting to them
# when they exist keeps a manual `./up.sh` from silently replacing a local build
# with the pinned release tags (which is what the base file alone would do).
if [ -z "${COMPOSE_FILE:-}" ] &&
	podman image exists localhost/auto-ontology-frontend:local; then
	export COMPOSE_FILE=docker-compose.yml:docker-compose.local.yml
	echo "==> using locally built images (${COMPOSE_FILE})"
fi

echo "==> starting (podman compose up -d)"
podman compose up -d --remove-orphans

echo "==> checking one-shot migrations"
for container in ao-pg-wait ao-migrate ao-frontend-migrate ao-backend-wait; do
	# `up -d` returns while these are still running; wait returns their exit code
	# once they finish (immediately when they already have).
	code=$(podman wait "$container" 2>/dev/null) || code=missing
	if [ "$code" != "0" ]; then
		echo "ERROR: $container did not exit 0 (got: $code); last 60 log lines:" >&2
		podman logs --tail 60 "$container" >&2 || true
		exit 1
	fi
done

wait_http() { # url name container [curl args...]
	local url=$1 name=$2 container=$3
	shift 3
	for _ in $(seq 1 150); do
		if curl -fsS -o /dev/null --max-time 3 "$@" "$url"; then
			echo "    ${name} ready"
			return 0
		fi
		sleep 2
	done
	echo "ERROR: ${name} did not answer ${url}; last 40 log lines of ${container}:" >&2
	podman logs --tail 40 "$container" >&2 || true
	return 1
}

echo "==> waiting for the app"
wait_http "http://127.0.0.1:${BACKEND_PORT}/api/health/live" "backend" auto-ontology
# `/` redirects to the login page; following it proves the Next.js server renders.
wait_http "${APP_URL}/" "public origin (${APP_URL})" ao-caddy -L

discovery=$(curl -s -o /dev/null -w '%{http_code}' "${APP_URL}/.well-known/oauth-authorization-server")
if [ "$discovery" != "200" ]; then
	echo "WARN: OAuth discovery returned $discovery (expected 200); MCP sign-in will not work" >&2
fi

# Rootless Podman has no timer driving container HEALTHCHECKs, so without this
# `podman ps` reports "(starting)" forever. Running them once records the real
# state for the surfaces above.
echo "==> recording healthchecks"
for container in ao-postgres auto-ontology ao-ingestion ao-frontend; do
	podman healthcheck run "$container" >/dev/null 2>&1 ||
		echo "WARN: $container healthcheck failed" >&2
done

cat <<EOF

Auto Ontology is up:
  UI / MCP      ${APP_URL}   (MCP at ${APP_URL}/mcp)
  FastAPI       127.0.0.1:${BACKEND_PORT}   (loopback only; trusts x-auto-ontology-user-id)
  Postgres      127.0.0.1:${POSTGRES_PORT}

Sign in with AUTO_ONTOLOGY_ADMIN_EMAIL / AUTO_ONTOLOGY_ADMIN_PASSWORD from .env.
Add a source database under Settings → Connections; nothing is ingested until then.
EOF