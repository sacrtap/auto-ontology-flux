// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { withPermission } from '@/auth/with-auth';
import { proxyToBackend } from '@/auth/proxy-backend';

// What each role actually resolves to right now: the database assignment, the
// environment chain, or a built-in default — computed by the resolver the
// services themselves use, so this page cannot drift from them. Relayed
// verbatim, including the backend's own failures.
export const GET = withPermission({ modelConfig: ['read'] })((req) => proxyToBackend(req));
