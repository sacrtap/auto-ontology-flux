#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
# All rights reserved.
# SPDX-License-Identifier: Apache-2.0
#
# Export the local CA Caddy uses for the public origin, plus trust instructions.
# Trusting it is a one-time step per machine; without it browsers warn and MCP
# clients refuse the endpoint.
set -euo pipefail
cd "$(dirname "$0")"

host=$(sed -n 's/^AO_PUBLIC_HOST=//p' .env | head -1)
port=$(sed -n 's/^AO_PUBLIC_PORT=//p' .env | head -1)
host=${host:-localhost}
port=${port:-13000}
out=caddy-root.crt

mountpoint=$(podman volume inspect ao_caddy_data --format '{{.Mountpoint}}' 2>/dev/null || true)
if [ -z "$mountpoint" ] ||
	! podman unshare cat "$mountpoint/caddy/pki/authorities/local/root.crt" >"$out" 2>/dev/null; then
	echo "ERROR: could not read the CA. Has the stack started at least once? (./up.sh)" >&2
	exit 1
fi
chmod 644 "$out"

cat <<EOF
Wrote $out — the CA behind https://$host:$port

Install it (one-time, needs sudo):

  Debian/Ubuntu — system store (what Chrome/Edge read; Firefox is separate):
    sudo cp $out /usr/local/share/ca-certificates/auto-ontology-caddy.crt
    sudo update-ca-certificates

  Firefox has its own store:
    Settings -> Privacy & Security -> Certificates -> View Certificates
      -> Authorities -> Import -> select $out -> trust for websites

  Any other machine that opens the UI or uses the MCP endpoint needs this file
  imported the same way. Verify with:
    curl --cacert $out https://$host:$port/
EOF