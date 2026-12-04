#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
# All rights reserved.
# SPDX-License-Identifier: Apache-2.0
#
# Stop the stack. Volumes (the catalog, semantic layer and vector store) are
# kept unless --wipe is given.
set -euo pipefail
cd "$(dirname "$0")"

if [ "${1:-}" = "--wipe" ]; then
	echo "WARNING: --wipe deletes the ao_pgdata volume: catalog, semantic layer,"
	echo "         conversations, users and embeddings all go with it."
	if [ "${2:-}" != "--yes" ]; then
		read -r -p "Type 'wipe' to continue: " answer
		[ "$answer" = "wipe" ] || { echo "aborted"; exit 1; }
	fi
	exec podman compose down --volumes --remove-orphans
fi

exec podman compose down --remove-orphans