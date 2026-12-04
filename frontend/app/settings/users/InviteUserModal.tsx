// SPDX-FileCopyrightText: Copyright (c) 2024-2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/common/Button';
import { Modal } from '@/common/modal';
import { Size, ButtonTheme } from '@/enums/button';
import { Role } from '@/enums/auth';

const inputClass =
	'w-full rounded-lg border border-zinc-200 bg-surface-default px-3 py-2 text-sm text-heading outline-none focus:border-action focus:ring-1 focus:ring-action dark:border-zinc-700 dark:bg-zinc-900';

export type InviteUserInput = {
	email: string;
	name: string;
	role: Role;
};

type InviteUserModalProps = {
	submitting: boolean;
	error: string | null;
	onClose: () => void;
	onInvite: (input: InviteUserInput) => void;
};

export const InviteUserModal = ({ submitting, error, onClose, onInvite }: InviteUserModalProps) => {
	const t = useTranslations('Settings.users.inspectInvite');
	const [email, setEmail] = useState('');
	const [name, setName] = useState('');
	const [role, setRole] = useState<Role>(Role.Viewer);

	return (
		<Modal open onClose={onClose} className="w-full max-w-md">
			<form
				className="space-y-4 p-5"
				onSubmit={(event) => {
					event.preventDefault();
					onInvite({ email, name, role });
				}}
			>
				<h2 className="text-sm font-semibold text-heading">{t('title')}</h2>
				<p className="text-xs text-secondary">{t('description')}</p>

				<label className="block space-y-1.5" htmlFor="invite-email">
					<span className="text-xs font-semibold text-body">{t('email')}</span>
					<input
						id="invite-email"
						className={inputClass}
						type="email"
						required
						autoComplete="off"
						value={email}
						onChange={(event) => setEmail(event.target.value)}
					/>
				</label>

				<label className="block space-y-1.5" htmlFor="invite-name">
					<span className="text-xs font-semibold text-body">
						{t('name')}{' '}
						<span className="font-normal text-secondary">{t('optional')}</span>
					</span>
					<input
						id="invite-name"
						className={inputClass}
						type="text"
						autoComplete="off"
						value={name}
						onChange={(event) => setName(event.target.value)}
					/>
				</label>

				<label className="block space-y-1.5" htmlFor="invite-role">
					<span className="text-xs font-semibold text-body">{t('role')}</span>
					<select
						id="invite-role"
						className={inputClass}
						value={role}
						onChange={(event) =>
							setRole(event.target.value === Role.Admin ? Role.Admin : Role.Viewer)
						}
					>
						<option value={Role.Viewer}>{t('roleViewer')}</option>
						<option value={Role.Admin}>{t('roleAdmin')}</option>
					</select>
				</label>

				{error ? <p className="text-xs text-error-text">{error}</p> : null}

				<div className="flex justify-end gap-2">
					<Button
						theme={ButtonTheme.Secondary}
						size={Size.SMALL}
						type="button"
						onClick={onClose}
					>
						{t('cancel')}
					</Button>
					<Button
						theme={ButtonTheme.Primary}
						size={Size.SMALL}
						type="submit"
						disabled={submitting}
					>
						{submitting ? t('inviting') : t('invite')}
					</Button>
				</div>
			</form>
		</Modal>
	);
};
