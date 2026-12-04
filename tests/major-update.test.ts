import assert from 'node:assert/strict';
import test from 'node:test';

import { isStaffUser } from '../src/permissions/rbac.ts';
import type { AuthUser } from '../src/types/api.ts';
import { parseCheckInScanPayload } from '../src/utils/qr.ts';
import { tournamentRegistrationSchema } from '../src/validation/schemas.ts';

test('tournamentRegistrationSchema allows offline payment option alongside gateways', () => {
  const res = tournamentRegistrationSchema.safeParse({
    tournamentId: 'mind-masters-open-s2',
    categoryId: 'open',
    playerName: 'Aarav Sharma',
    email: 'aarav@example.com',
    phone: '9876543210',
    city: 'Agra',
    preferredPaymentGateway: 'offline',
  });
  assert.equal(res.success, true);
});

test('parseCheckInScanPayload recognizes permanent physical Table QR tokens cleanly', () => {
  const parsed = parseCheckInScanPayload('ckc:table:mind-masters-open-s2:tbl_abc123def456');
  assert.equal(parsed.kind, 'table');
  assert.equal(parsed.tournamentId, 'mind-masters-open-s2');
  assert.equal(parsed.query, 'ckc:table:mind-masters-open-s2:tbl_abc123def456');

  const rawToken = parseCheckInScanPayload('https://www.chessknightclub.in/table/tbl_xyz789');
  assert.equal(rawToken.kind, 'table');
});

test('Team Connect / Staff access strictly blocks normal player accounts', () => {
  const playerUser: AuthUser = {
    id: 'usr_player',
    username: 'player1',
    fullName: 'Normal Player',
    firstName: 'Normal',
    lastName: 'Player',
    email: 'player@example.com',
    role: 'player',
    panelPermissions: [],
    isActive: true,
    ckcPlayerId: 'CKC-2026-000101',
  };
  assert.equal(isStaffUser(playerUser), false);

  const staffUser: AuthUser = {
    ...playerUser,
    id: 'usr_staff',
    role: 'tournament_manager',
    panelPermissions: ['tournaments', 'registrations'],
  };
  assert.equal(isStaffUser(staffUser), true);

  const adminUser: AuthUser = {
    ...playerUser,
    id: 'usr_admin',
    role: 'admin',
    panelPermissions: ['team'],
  };
  assert.equal(isStaffUser(adminUser), true);
});
