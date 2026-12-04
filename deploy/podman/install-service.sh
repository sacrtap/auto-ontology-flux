#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
# All rights reserved.
# SPDX-License-Identifier: Apache-2.0
#
# Install a systemd --user unit that brings the stack up after login/boot.
# Requires lingering for boot without an active session:
#   loginctl enable-linger "$USER"
#
# Usage: ./install-service.sh [--now] [--local]
#
#   --now    start the unit immediately
#   --local  layer docker-compose.local.yml over the base file, so the unit runs
#            the locally built `localhost/auto-ontology*:local` images. Without
#            it the base file's pinned release tags are used and a local build is
#            replaced at the next start.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
podman=$(command -v podman)
unit_dir="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
unit="$unit_dir/auto-ontology.service"

start_now=0
compose_env=""
compose_note="pinned release images from docker-compose.yml"
for arg in "$@"; do
	case "$arg" in
	--now) start_now=1 ;;
	--local)
		compose_env="Environment=COMPOSE_FILE=$here/docker-compose.yml:$here/docker-compose.local.yml"
		compose_note="locally built images, docker-compose.local.yml layered on the base file"
		;;
	*)
		echo "unknown option: $arg" >&2
		exit 2
		;;
	esac
done

mkdir -p "$unit_dir"
cat >"$unit" <<EOF
[Unit]
Description=Auto Ontology (rootless Podman)
Wants=podman.socket
After=podman.socket network-online.target

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=$here
Environment=PATH=/usr/local/bin:/usr/bin:/bin
# Compose file: $compose_note
$compose_env
ExecStart=$podman compose up -d --remove-orphans
# Rootless Podman runs no HEALTHCHECK timer, so record one round here or
# "podman ps" reports every healthchecked container as "(starting)" forever.
ExecStartPost=-$podman healthcheck run ao-postgres
ExecStartPost=-$podman healthcheck run auto-ontology
ExecStartPost=-$podman healthcheck run ao-ingestion
ExecStartPost=-$podman healthcheck run ao-frontend
ExecStop=$podman compose down --remove-orphans
TimeoutStartSec=1800
TimeoutStopSec=300
Delegate=yes

[Install]
WantedBy=default.target
EOF

systemctl --user daemon-reload
systemctl --user enable auto-ontology.service
echo "installed $unit"
if [ "$start_now" = 1 ]; then
	systemctl --user start auto-ontology.service
fi