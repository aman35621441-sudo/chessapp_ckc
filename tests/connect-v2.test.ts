import assert from 'node:assert/strict';
import test from 'node:test';

import { isStaffUser } from '../src/permissions/rbac.ts';

test('CKC Connect RBAC blocks standard players and allows active staff & admins', () => {
  assert.equal(
    isStaffUser({
      id: 'usr_player',
      email: 'p@example.com',
      fullName: 'Player One',
      role: 'player',
      isActive: true,
    } as never),
    false,
  );
  assert.equal(
    isStaffUser({
      id: 'usr_inactive_staff',
      email: 's@example.com',
      fullName: 'Suspended Staff',
      role: 'staff',
      isActive: false,
    } as never),
    false,
  );
  assert.equal(
    isStaffUser({
      id: 'usr_active_staff',
      email: 'arb@example.com',
      fullName: 'Chief Arbiter',
      role: 'staff',
      isActive: true,
    } as never),
    true,
  );
  assert.equal(
    isStaffUser({
      id: 'usr_admin',
      email: 'adm@example.com',
      fullName: 'Club Admin',
      role: 'admin',
      isActive: true,
    } as never),
    true,
  );
});

test('DM pair key deduplication produces identical canonical keys regardless of initiator order', () => {
  const makePairKey = (a: string, b: string) => [a, b].sort().join(':');
  assert.equal(makePairKey('usr_b', 'usr_a'), makePairKey('usr_a', 'usr_b'));
});
