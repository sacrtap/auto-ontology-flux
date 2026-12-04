// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import type { OpenApiRoute } from '@/types/openapi';
import { providerTestBody, providerTestResultSchema } from '../openapi';

export const openapi: OpenApiRoute = {
	post: {
		body: {
			description:
				'A stored provider id, a draft provider, or both (the draft wins per ' +
				'field). A keyless draft reuses the stored key; `kind` selects the probe.',
			schema: providerTestBody,
		},
		responses: {
			200: {
				description:
					'Probe outcome. An unreachable or rejecting endpoint is still `ok: ' +
					'false` with its `status` and `error`, never a 5xx. Embed probes report ' +
					'the vector `dimensions`.',
				schema: providerTestResultSchema,
			},
		},
	},
};
