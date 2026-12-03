import assert from 'node:assert/strict';
import test from 'node:test';

import {
  getStaffCapabilities,
  hasFullAdminAccess,
  hasPanelPermission,
  isStaffUser,
} from '../src/permissions/rbac.ts';
import type { AuthUser } from '../src/types/api.ts';

function makeUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: 'usr_1',
    username: 'player1',
    fullName: 'Aarav Sharma',
    firstName: 'Aarav',
    lastName: 'Sharma',
    email: 'aarav@example.com',
    role: 'player',
    panelPermissions: [],
    isActive: true,
    ckcPlayerId: 'CKC-2026-00012',
    ...overrides,
  };
}

test('standard active player is never granted staff access', () => {
  const player = makeUser({ role: 'player', panelPermissions: [] });
  assert.equal(isStaffUser(player), false);
  assert.equal(hasFullAdminAccess(player), false);
  assert.equal(hasPanelPermission(player, 'tournaments'), false);
  const caps = getStaffCapabilities(player);
  assert.equal(caps.canViewOverview, false);
  assert.equal(caps.canScanCheckIn, false);
  assert.equal(caps.canManageRounds, false);
  assert.equal(caps.canViewFinance, false);
});

test('inactive staff member is denied all staff privileges', () => {
  const disabledStaff = makeUser({
    role: 'staff',
    isActive: false,
    panelPermissions: ['registrations', 'tournaments', 'finance'],
  });
  assert.equal(isStaffUser(disabledStaff), false);
  assert.equal(hasPanelPermission(disabledStaff, 'finance'), false);
});

test('desk arbiter with scoped panelPermissions sees only permitted tools', () => {
  const arbiter = makeUser({
    role: 'staff',
    isActive: true,
    panelPermissions: ['registrations', 'tournaments'],
  });
  assert.equal(isStaffUser(arbiter), true);
  assert.equal(hasFullAdminAccess(arbiter), false);
  const caps = getStaffCapabilities(arbiter);
  assert.equal(caps.canViewOverview, true);
  assert.equal(caps.canScanCheckIn, true);
  assert.equal(caps.canManageRounds, true);
  assert.equal(caps.canViewFinance, false);
  assert.equal(caps.canViewAuditLogs, false);
});

test('founder / admin role unlocks full staff capabilities', () => {
  const founder = makeUser({
    role: 'super_admin',
    isActive: true,
    panelPermissions: [],
  });
  assert.equal(isStaffUser(founder), true);
  assert.equal(hasFullAdminAccess(founder), true);
  const caps = getStaffCapabilities(founder);
  assert.equal(caps.canViewFinance, true);
  assert.equal(caps.canViewAuditLogs, true);
  assert.equal(caps.canManageTeam, true);
});
