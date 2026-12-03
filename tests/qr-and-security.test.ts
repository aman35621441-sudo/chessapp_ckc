import assert from 'node:assert/strict';
import test from 'node:test';

import { sanitizeDraftFields } from '../src/utils/format.ts';
import {
  buildEntryPassQrValue,
  buildMembershipQrValue,
  parseCheckInScanPayload,
} from '../src/utils/qr.ts';

test('buildEntryPassQrValue excludes sensitive PII and encodes registration + tournament ID', () => {
  const qr = buildEntryPassQrValue({
    id: 'reg_987654',
    tournamentId: 'mind-masters-open-s2',
    ckcPlayerId: 'CKC-2026-00045',
  });
  assert.equal(qr.includes('reg_987654'), true);
  assert.equal(qr.includes('mind-masters-open-s2'), true);
  assert.equal(qr.includes('phone'), false);
  assert.equal(qr.includes('aadhaar'), false);
  assert.equal(qr.includes('@'), false);

  const parsed = parseCheckInScanPayload(qr);
  assert.equal(parsed.kind, 'registration');
  assert.equal(parsed.query, 'reg_987654');
  assert.equal(parsed.tournamentId, 'mind-masters-open-s2');
});

test('parseCheckInScanPayload parses verification URLs, certificate links, and CKC IDs cleanly', () => {
  const memberQr = buildMembershipQrValue('ckc-2026-00101');
  const parsedMember = parseCheckInScanPayload(memberQr);
  assert.equal(parsedMember.kind, 'player');
  assert.equal(parsedMember.query, 'CKC-2026-00101');

  const parsedCert = parseCheckInScanPayload(
    'https://www.chessknightclub.in/verify?code=CKC-CERT-9911',
  );
  assert.equal(parsedCert.kind, 'certificate');
  assert.equal(parsedCert.query, 'CKC-CERT-9911');

  const directId = parseCheckInScanPayload('CKC-2026-00888');
  assert.equal(directId.kind, 'player');
  assert.equal(directId.query, 'CKC-2026-00888');
});

test('sanitizeDraftFields strips Aadhaar, passwords, UTRs, tokens, and signatures before local storage', () => {
  const safe = sanitizeDraftFields({
    categoryId: 'open',
    playerName: 'Aman Kumar',
    city: 'Firozabad',
    aadhaarNumber: '123456789012',
    password: 'SecretPassword',
    utrNumber: 'UTR999999',
    signature: 'hmac_sig',
    token: 'jwt_token',
  } as Record<string, unknown>);

  assert.equal(safe.categoryId, 'open');
  assert.equal(safe.playerName, 'Aman Kumar');
  assert.equal(safe.city, 'Firozabad');
  assert.equal('aadhaarNumber' in safe, false);
  assert.equal('password' in safe, false);
  assert.equal('utrNumber' in safe, false);
  assert.equal('signature' in safe, false);
  assert.equal('token' in safe, false);
});
