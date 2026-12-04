// SPDX-FileCopyrightText: Copyright (c) 2024-2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useQueryClient } from '@tanstack/react-query';
import { useSession } from '@/auth/auth-client';
import { Role } from '@/enums/auth';
import { invitationsApi } from '@/api/invitations';
import { usersApi } from '@/api/users';
import { Button, CopyButton } from '@/common/Button';
import { useFormatDate } from '@/common/useFormatDate';
import { Icon, IconName } from '@/common/icons';
import { Size, ButtonTheme } from '@/enums/button';
import { InvitationKind, InvitationStatus } from '@/enums/invitation';
import { ToastVariant } from '@/enums/toast';
import { Table } from '@/common/Table';
import { SkeletonTable } from '@/common/Skeleton';
import { Toast } from '@/common/Toast';
import { PopoverMenu } from '@/common/PopoverMenu';
import { ConfirmModal } from '@/common/modal';
import type { TableColumn } from '@/types/table';
import type { UpdateUserInput, User } from '@/types/auth';
import type { Invitation } from '@/types/invitation';
import { invalidateOwners } from '@/lib/queries/owners';
import { GroupsSection } from './GroupsSection';
import { EditUserModal } from './EditUserModal';
import { InviteUserModal, type InviteUserInput } from './InviteUserModal';

const INVITATION_STATUS_KEY: Record<InvitationStatus, 'statusActive' | 'statusExpired'> = {
	[InvitationStatus.Active]: 'statusActive',
	[InvitationStatus.Expired]: 'statusExpired',
};

const INVITATION_KIND_KEY: Record<InvitationKind, 'kindInvite' | 'kindReset'> = {
	[InvitationKind.Invite]: 'kindInvite',
	[InvitationKind.Reset]: 'kindReset',
};

const actionErrorMessage = (error: unknown, fallback: string): string => {
	if (typeof error === 'object' && error && 'message' in error) {
		const message = (error as { message?: string }).message;
		if (message) return message;
	}
	return fallback;
};

export const UsersManager = () => {
	const t = useTranslations('Settings.users');
	const formatDate = useFormatDate();
	const queryClient = useQueryClient();
	const { data: session } = useSession();
	const [users, setUsers] = useState<User[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [busyId, setBusyId] = useState<string | null>(null);
	const [groupsRefresh, setGroupsRefresh] = useState(0);
	const [inviteOpen, setInviteOpen] = useState(false);
	const [inviting, setInviting] = useState(false);
	const [inviteError, setInviteError] = useState<string | null>(null);
	const [editingUser, setEditingUser] = useState<User | null>(null);
	const [editing, setEditing] = useState(false);
	const [editError, setEditError] = useState<string | null>(null);
	const [pendingDeleteUser, setPendingDeleteUser] = useState<User | null>(null);
	const [invitations, setInvitations] = useState<Invitation[]>([]);

	const currentUserId = session?.user.id;
	const adminCount = users.filter((user) => user.role === Role.Admin).length;
	const editingRoleLockedReason =
		editingUser?.id === currentUserId
			? t('roleLockedSelf')
			: editingUser?.role === Role.Admin && adminCount <= 1
				? t('roleLockedLastAdmin')
				: null;

	useEffect(() => {
		void Promise.all([usersApi.list(), invitationsApi.list()]).then(([listed, invited]) => {
			setUsers(listed.users);
			setError(listed.error ?? (invited.error ? (invited.message ?? null) : null));
			if (!invited.error) setInvitations(invited.invitations);
			setLoading(false);
		});
	}, []);

	const runAction = async (id: string, action: () => Promise<{ error?: unknown }>) => {
		setBusyId(id);
		setError(null);
		const actionResult = await action();
		if (actionResult.error) {
			setError(actionErrorMessage(actionResult.error, t('actionFailed')));
		} else {
			await invalidateOwners(queryClient);
		}
		const listed = await usersApi.list();
		setUsers(listed.users);
		if (listed.error) setError(listed.error);
		setGroupsRefresh((current) => current + 1);
		setBusyId(null);
	};

	const inviteUser = async ({ email, name, role }: InviteUserInput) => {
		setInviting(true);
		setInviteError(null);
		const result = await invitationsApi.create({ email, name, role });
		if (result.error) {
			setInviteError(result.message ?? t('inviteFailed'));
			setInviting(false);
			return;
		}
		setInviteOpen(false);
		setInviting(false);
		const [listed, invited] = await Promise.all([usersApi.list(), invitationsApi.list()]);
		setUsers(listed.users);
		if (listed.error) setError(listed.error);
		if (invited.error) setError(invited.message ?? t('loadInvitationsFailed'));
		else setInvitations(invited.invitations);
	};

	const editUser = async (user: User, input: UpdateUserInput) => {
		if (user.id === currentUserId && input.role !== user.role) {
			setEditError(t('roleLockedSelf'));
			return;
		}
		if (user.role === Role.Admin && adminCount <= 1 && input.role !== Role.Admin) {
			setEditError(t('roleLockedLastAdmin'));
			return;
		}
		setEditing(true);
		setEditError(null);
		const result = await usersApi.update(user.id, input);
		if (result.error) {
			setEditError(actionErrorMessage(result.error, t('editFailed')));
			setEditing(false);
			return;
		}
		await invalidateOwners(queryClient);
		const listed = await usersApi.list();
		if (listed.error) {
			setError(listed.error);
		} else {
			setUsers(listed.users);
		}
		setEditingUser(null);
		setEditing(false);
	};

	const deleteUser = (user: User) => {
		setPendingDeleteUser(user);
	};

	const confirmDeleteUser = async () => {
		if (!pendingDeleteUser) return;
		await runAction(pendingDeleteUser.id, () => usersApi.remove(pendingDeleteUser.id));
		setPendingDeleteUser(null);
	};

	const resetPassword = (user: User) => {
		void (async () => {
			setBusyId(user.id);
			setError(null);
			const result = await invitationsApi.resetPassword(user.id);
			if (result.error) {
				setError(result.message ?? t('resetFailed'));
				setBusyId(null);
				return;
			}
			const [listed, invited] = await Promise.all([usersApi.list(), invitationsApi.list()]);
			setUsers(listed.users);
			if (listed.error) setError(listed.error);
			if (invited.error) setError(invited.message ?? t('loadInvitationsFailed'));
			else setInvitations(invited.invitations);
			setBusyId(null);
		})();
	};

	const deleteInvitation = (invitation: Invitation) => {
		void (async () => {
			setBusyId(invitation.id);
			setError(null);
			const result = await invitationsApi.remove(invitation.id);
			if (result.error) {
				setError(result.message ?? t('deleteInvitationFailed'));
				setBusyId(null);
				return;
			}
			setInvitations((rows) => rows.filter((row) => row.id !== invitation.id));
			setBusyId(null);
		})();
	};

	const columns: TableColumn<User>[] = [
		{
			key: 'user',
			header: t('columns.user'),
			cell: (user) => (
				<div>
					<div className="font-semibold">{user.name || '—'}</div>
					<div className="text-xs text-secondary">{user.email}</div>
				</div>
			),
		},
		{
			key: 'role',
			header: t('columns.role'),
			width: 'w-32',
			nowrap: true,
			cell: (user) => (user.role === Role.Admin ? t('roles.admin') : t('roles.viewer')),
		},
		{
			key: 'actions',
			header: t('columns.actions'),
			width: 'w-16',
			nowrap: true,
			headerClassName: 'text-right',
			cell: (user) => {
				const isAdmin = user.role === Role.Admin;
				// Never let the last admin be demoted or deleted.
				const isLastAdmin = isAdmin && adminCount <= 1;
				const isSelf = currentUserId != null && user.id === currentUserId;
				const busy = busyId === user.id;
				return (
					<div className="flex justify-end">
						<PopoverMenu
							items={[
								{
									label: t('edit'),
									icon: <Icon name={IconName.Pencil} className="h-3.5 w-3.5" />,
									onClick: () => {
										setEditError(null);
										setEditingUser(user);
									},
								},
								{
									label: t('resetPassword'),
									icon: <Icon name={IconName.Key} className="h-3.5 w-3.5" />,
									onClick: () => resetPassword(user),
									disabled: isSelf,
								},
								{
									label: t('delete'),
									icon: <Icon name={IconName.Trash} className="h-3.5 w-3.5" />,
									onClick: () => void deleteUser(user),
									disabled: isLastAdmin,
									danger: true,
								},
							]}
							trigger={({ toggle }) => (
								<Button
									theme={ButtonTheme.IconNeutral}
									size={Size.SMALL}
									iconOnly
									type="button"
									disabled={busy}
									onClick={toggle}
									aria-label={t('actionsFor', { name: user.name || user.email })}
								>
									<Icon name={IconName.DotsVertical} className="h-4 w-4" />
								</Button>
							)}
						/>
					</div>
				);
			},
		},
	];

	const invitationColumns: TableColumn<Invitation>[] = [
		{
			key: 'email',
			header: t('invitations.columns.email'),
			cell: (invitation) => invitation.email,
		},
		{
			key: 'kind',
			header: t('invitations.columns.type'),
			width: 'w-36',
			nowrap: true,
			cell: (invitation) => t(`invitations.${INVITATION_KIND_KEY[invitation.kind]}`),
		},
		{
			key: 'role',
			header: t('invitations.columns.role'),
			width: 'w-28',
			nowrap: true,
			cell: (invitation) =>
				invitation.role === Role.Admin ? t('roles.admin') : t('roles.viewer'),
		},
		{
			key: 'status',
			header: t('invitations.columns.status'),
			width: 'w-28',
			nowrap: true,
			cell: (invitation) => t(`invitations.${INVITATION_STATUS_KEY[invitation.status]}`),
		},
		{
			key: 'expires',
			header: t('invitations.columns.expires'),
			width: 'w-40',
			nowrap: true,
			cell: (invitation) => formatDate(invitation.expires_at, 'MMM DD YYYY HH:mm'),
		},
		{
			key: 'link',
			header: t('invitations.columns.link'),
			truncate: true,
			maxWidthClass: 'max-w-md',
			title: (invitation) => invitation.url ?? '',
			cell: (invitation) =>
				invitation.url ? (
					<div className="group flex min-w-0 items-center gap-1">
						<code
							className="min-w-0 truncate font-mono text-xs text-body"
							title={invitation.url}
						>
							{invitation.url}
						</code>
						<CopyButton text={invitation.url} className="shrink-0 opacity-100" />
					</div>
				) : (
					<span className="text-secondary">—</span>
				),
		},
		{
			key: 'actions',
			header: t('invitations.columns.actions'),
			width: 'w-28',
			nowrap: true,
			headerClassName: 'text-right',
			cell: (invitation) => (
				<div className="flex justify-end">
					<Button
						theme={ButtonTheme.DangerOutline}
						size={Size.SMALL}
						type="button"
						disabled={busyId === invitation.id}
						onClick={() => deleteInvitation(invitation)}
					>
						{t('invitations.delete')}
					</Button>
				</div>
			),
		},
	];

	return (
		<div className="h-full overflow-auto p-6">
			<div className="mx-auto max-w-6xl">
				<div className="mb-4">
					<h1 className="mb-1 text-xl font-semibold text-heading">{t('title')}</h1>
					<p className="text-xs text-secondary">{t('subtitle')}</p>
				</div>

				{loading ? (
					<div role="status" aria-label={t('loadingUsers')}>
						<SkeletonTable columns={3} rows={8} />
					</div>
				) : (
					<Table
						columns={columns}
						rows={users}
						rowKey={(user) => user.id}
						layout="auto"
						emptyMessage={t('usersEmpty')}
					/>
				)}

				<GroupsSection users={users} usersLoading={loading} refreshToken={groupsRefresh} />

				<div className="mt-8">
					<div className="mb-3 flex items-start justify-between gap-4">
						<div className="min-w-0">
							<h2 className="mb-1 text-sm font-semibold text-heading">
								{t('invitations.title')}
							</h2>
							<p className="text-xs text-secondary">{t('invitations.description')}</p>
						</div>
						<Button
							theme={ButtonTheme.Primary}
							size={Size.SMALL}
							type="button"
							onClick={() => {
								setInviteError(null);
								setInviteOpen(true);
							}}
						>
							<Icon name={IconName.Plus} className="mr-1.5 h-4 w-4" />
							{t('invitations.invite')}
						</Button>
					</div>
					{loading ? (
						<div role="status" aria-label={t('loadingInvitations')}>
							<SkeletonTable columns={5} rows={4} />
						</div>
					) : (
						<Table
							columns={invitationColumns}
							rows={invitations}
							rowKey={(invitation) => invitation.id}
							layout="auto"
							emptyMessage={t('invitationsEmpty')}
						/>
					)}
				</div>
			</div>

			{inviteOpen ? (
				<InviteUserModal
					submitting={inviting}
					error={inviteError}
					onClose={() => setInviteOpen(false)}
					onInvite={(input) => {
						void inviteUser(input);
					}}
				/>
			) : null}

			{editingUser ? (
				<EditUserModal
					user={editingUser}
					roleLockedReason={editingRoleLockedReason}
					submitting={editing}
					error={editError}
					onClose={() => {
						if (!editing) setEditingUser(null);
					}}
					onEdit={(input) => {
						void editUser(editingUser, input);
					}}
				/>
			) : null}

			<ConfirmModal
				open={pendingDeleteUser !== null}
				title={t('deleteUser.title')}
				message={
					pendingDeleteUser == null
						? ''
						: t('deleteUser.message', {
								name: pendingDeleteUser.name || pendingDeleteUser.email,
							})
				}
				confirmLabel={t('deleteUser.confirm')}
				onConfirm={confirmDeleteUser}
				onCancel={() => {
					if (pendingDeleteUser == null || busyId !== pendingDeleteUser.id) {
						setPendingDeleteUser(null);
					}
				}}
				confirming={pendingDeleteUser != null && busyId === pendingDeleteUser.id}
			/>

			<Toast
				open={error !== null}
				message={error ?? ''}
				variant={ToastVariant.Error}
				onClose={() => setError(null)}
			/>
		</div>
	);
};
