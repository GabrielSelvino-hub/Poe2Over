import type { ClanInvite, ClanRole } from './types.js';

/**
 * Clan invite visibility rules (pure, shared by every route that could return an invite code).
 *
 * - The clan invite is NOT the personal share code and NOT the recovery code.
 * - owner/officer: may see, copy and create invites. Creating never revokes an existing one.
 * - owner only: revoke/rotate an active invite and change the "show code to members" option.
 * - member: sees an active code only when the owner turned the option on (default: hidden, also for old clans).
 * - Revoked, expired or used-up codes are never returned to plain members.
 */

export function canManageInvites(role: ClanRole | null): boolean {
  return role === 'owner' || role === 'officer';
}

export function canRevokeInvites(role: ClanRole | null): boolean {
  return role === 'owner';
}

export function canViewInvites(role: ClanRole | null, visibleToMembers: boolean): boolean {
  if (!role) return false;
  return canManageInvites(role) || visibleToMembers;
}

export function isInviteActive(inv: ClanInvite, now = Date.now()): boolean {
  if (inv.revoked) return false;
  if (inv.expiresAt && Date.parse(inv.expiresAt) < now) return false;
  if (inv.maxUses !== null && inv.usesCount >= inv.maxUses) return false;
  return true;
}

/** Invites a caller may receive. Returns [] when the role may not see codes at all. */
export function invitesVisibleTo(
  role: ClanRole | null,
  visibleToMembers: boolean,
  invites: ClanInvite[],
  now = Date.now(),
): ClanInvite[] {
  if (!canViewInvites(role, visibleToMembers)) return [];
  if (canManageInvites(role)) return invites.filter((i) => !i.revoked);
  return invites.filter((i) => isInviteActive(i, now));
}
