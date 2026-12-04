// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Mirrors the `@/*` alias in tsconfig.json, so a test can import a module that
// imports app code the same way the app does. Without it, anything reachable
// only through `@/` fails to resolve under vitest while compiling under `tsc`.
export default defineConfig({
	resolve: {
		alias: { '@': fileURLToPath(new URL('.', import.meta.url)) },
	},
	test: {
		environment: 'node',
	},
});
