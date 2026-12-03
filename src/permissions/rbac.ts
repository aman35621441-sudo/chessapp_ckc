import type { AuthUser, PanelPermission } from '@/types/api';

const STAFF_ROLES = new Set([
  'admin',
  'super_admin',
  'staff',
  'arbiter',
  'organizer',
  'moderator',
  'manager',
  'coach',
  'founder',
]);

const FULL_ACCESS_ROLES = new Set(['admin', 'super_admin', 'founder']);

export function normalizeRole(role?: string | null): string {
  return (role ?? '').trim().toLowerCase();
}

export function isStaffUser(user?: AuthUser | null): boolean {
  if (!user || !user.isActive) return false;
  const role = normalizeRole(user.role);
  if (STAFF_ROLES.has(role)) return true;
  return Array.isArray(user.panelPermissions) && user.panelPermissions.length > 0;
}

export function hasFullAdminAccess(user?: AuthUser | null): boolean {
  if (!user || !user.isActive) return false;
  return FULL_ACCESS_ROLES.has(normalizeRole(user.role));
}

export function hasPanelPermission(
  user: AuthUser | null | undefined,
  permission: PanelPermission,
): boolean {
  if (!isStaffUser(user)) return false;
  if (hasFullAdminAccess(user)) return true;
  return Array.isArray(user?.panelPermissions) && user.panelPermissions.includes(permission);
}

export function hasAnyPanelPermission(
  user: AuthUser | null | undefined,
  permissions: readonly PanelPermission[],
): boolean {
  return permissions.some((permission) => hasPanelPermission(user, permission));
}

export interface StaffWorkspaceCapabilities {
  canViewOverview: boolean;
  canManagePlayers: boolean;
  canManageRegistrations: boolean;
  canScanCheckIn: boolean;
  canManageRounds: boolean;
  canManageTournaments: boolean;
  canManageResults: boolean;
  canViewFinance: boolean;
  canManageAnnouncements: boolean;
  canManageInquiries: boolean;
  canManageAcademy: boolean;
  canManageCertificates: boolean;
  canViewAuditLogs: boolean;
  canManageTeam: boolean;
}

export function getStaffCapabilities(
  user?: AuthUser | null,
): StaffWorkspaceCapabilities {
  const staff = isStaffUser(user);
  return {
    canViewOverview: staff,
    canManagePlayers: hasPanelPermission(user, 'players'),
    canManageRegistrations: hasAnyPanelPermission(user, ['registrations', 'players']),
    canScanCheckIn: hasAnyPanelPermission(user, ['registrations', 'tournaments', 'players']),
    canManageRounds: hasPanelPermission(user, 'tournaments'),
    canManageTournaments: hasPanelPermission(user, 'tournaments'),
    canManageResults: hasAnyPanelPermission(user, ['tournaments', 'certificates', 'reports']),
    canViewFinance: hasPanelPermission(user, 'finance'),
    canManageAnnouncements: hasAnyPanelPermission(user, ['announcements', 'marketing']),
    canManageInquiries: hasPanelPermission(user, 'inquiries'),
    canManageAcademy: hasPanelPermission(user, 'academy'),
    canManageCertificates: hasPanelPermission(user, 'certificates'),
    canViewAuditLogs: hasAnyPanelPermission(user, ['audit_logs', 'settings']),
    canManageTeam: hasPanelPermission(user, 'team'),
  };
}
