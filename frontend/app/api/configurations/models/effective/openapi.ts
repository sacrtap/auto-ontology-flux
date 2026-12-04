// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import type { OpenApiRoute } from '@/types/openapi';
import { effectiveConfigSchema } from '../openapi';

export const openapi: OpenApiRoute = {
	get: {
		responses: {
			200: {
				description:
					'For each role: where the effective values come from (`database`, ' +
					'`environment` or `builtin`), the endpoint and model, whether a key is ' +
					'set (never the key), and the provider it came from when there is one.',
				schema: effectiveConfigSchema,
			},
		},
	},
};
