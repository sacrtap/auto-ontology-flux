// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { requireAdmin } from '@/auth/auth-guards';
import { readMcpEndpoint } from '@/lib/mcp';
import { McpIntegrationView } from './McpIntegrationView';

// Read on the server: the address is a deployment-time env value, and the
// audience the OAuth tokens carry comes from the same reader.
const McpIntegrationPage = async () => {
	await requireAdmin();
	const { url, configured } = readMcpEndpoint();

	return <McpIntegrationView endpoint={url} configured={configured} />;
};

export const generateMetadata = async (): Promise<Metadata> => {
	const t = await getTranslations('Settings.meta');
	return { title: t('mcpTitle') };
};

export default McpIntegrationPage;
