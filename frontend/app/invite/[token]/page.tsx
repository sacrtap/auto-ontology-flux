// SPDX-FileCopyrightText: Copyright (c) 2024-2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { getTranslations } from 'next-intl/server';
import { Icon, IconName } from '@/common/icons';
import { LocaleSwitcher } from '@/common/LocaleSwitcher';
import { getOpenInvitation } from '@/lib/invitations';
import { InviteSetPassword } from './InviteSetPassword';

const InvitePage = async ({ params }: { params: Promise<{ token: string }> }) => {
	const t = await getTranslations('Auth.invite');
	const { token } = await params;
	const invitation = await getOpenInvitation(token);
	if (!invitation) {
		return (
			<div className="relative flex h-full w-full items-center justify-center bg-surface-default p-6 dark:bg-zinc-950">
				<div className="absolute right-6 top-6">
					<LocaleSwitcher />
				</div>
				<div className="flex max-w-sm flex-col items-center gap-4 text-center">
					<div className="flex items-center gap-2">
						<Icon name={IconName.NvidiaLogo} className="h-6 w-6" />
						<span className="text-xl font-semibold text-heading">Auto Ontology</span>
					</div>
					<p className="text-sm text-body">{t('invalid')}</p>
				</div>
			</div>
		);
	}
	return <InviteSetPassword token={token} email={invitation.email} kind={invitation.kind} />;
};

export default InvitePage;
