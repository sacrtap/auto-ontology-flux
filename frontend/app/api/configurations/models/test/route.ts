// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { withPermission } from '@/auth/with-auth';
import { proxyToBackend } from '@/auth/proxy-backend';

// Probe a provider (stored, draft, or both merged) in the backend. The probe
// speaks the same wire shapes production does, which is why it must not be
// re-implemented here. Relayed verbatim; an unreachable endpoint is a 200 with
// `ok: false` from the backend, not an error from this route.
export const POST = withPermission({ modelConfig: ['manage'] })((req) => proxyToBackend(req));
