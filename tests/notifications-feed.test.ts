import assert from 'node:assert/strict';
import test from 'node:test';

import { buildNotificationFeedFromPortal } from '../src/utils/notificationsFeed.ts';
import type { PlayerPortalResponse } from '../src/types/api.ts';
import { normalizePlayerPortal } from '../src/utils/playerPortal.ts';

test('buildNotificationFeedFromPortal merges pairings, registrations, announcements, results, and unread flags', () => {
  const mockPortal = {
    profile: {
      id: 'u1',
      username: 'p1',
      fullName: 'Kavya Verma',
      firstName: 'Kavya',
      lastName: 'Verma',
      email: 'kavya@example.com',
      role: 'player',
      panelPermissions: [],
      isActive: true,
    },
    stats: {},
    registrations: [
      {
        id: 'reg_1',
        tournamentId: 't_1',
        tournamentTitle: 'Mind Masters S2',
        categoryId: 'open',
        playerName: 'Kavya Verma',
        email: 'kavya@example.com',
        paymentStatus: 'paid',
        registrationStatus: 'confirmed',
        createdAtIso: '2026-12-01T10:00:00.000Z',
      },
    ],
    results: [
      {
        id: 'res_1',
        tournamentId: 't_0',
        tournamentTitle: 'District Rapid',
        rank: 2,
        playerName: 'Kavya Verma',
        createdAtIso: '2026-11-20T12:00:00.000Z',
      },
    ],
    livePairings: [
      {
        id: 'pair_1',
        roundId: 'rnd_1',
        tournamentId: 't_1',
        categoryKey: 'open',
        boardNumber: 3,
        whiteRegistrationId: 'reg_1',
        whitePlayerName: 'Kavya Verma',
        blackPlayerName: 'Riya Singh',
        result: 'pending' as const,
      },
    ],
    tournaments: [],
    announcements: [
      {
        id: 'ann_1',
        title: 'Players Meeting at 9 AM',
        message: 'Report 30 minutes before Round 1.',
        createdAtIso: '2026-12-02T08:00:00.000Z',
      },
    ],
    academyWaitlist: [],
    academyEnrollments: [],
    academyCatalogue: [],
    academyPuzzles: [],
    academyPuzzleScore: 0,
    academySolvedPuzzleIds: [],
    academyLibrary: [],
    academyQuizzes: [],
    academyQuizAttempts: [],
    academyCertificates: [],
    academyLeaderboard: [],
    academyBadges: [],
    academySkills: [],
    inquiries: [],
  } as PlayerPortalResponse;

  const feed = buildNotificationFeedFromPortal(mockPortal, new Set(['ann:ann_1']));
  assert.equal(feed.length, 4);
  const ann = feed.find((i) => i.id === 'ann:ann_1');
  const pairing = feed.find((i) => i.id === 'pairing:pair_1');
  assert.equal(ann?.read, true);
  assert.equal(pairing?.read, false);
});

test('portal normalizes legacy registration data used by notifications and entry passes', () => {
  const portal = normalizePlayerPortal({
    ...({} as PlayerPortalResponse),
    registrations: [
      {
        id: 'reg_1',
        tournament_id: 't_1',
        category_id: 'open',
        category_name: 'Open',
        payment_status: 'paid_verified',
        registration_status: 'confirmed',
        entry_fee_inr: 500,
        created_at: '2026-12-01T10:00:00.000Z',
      },
      { id: 'reg_2', tournamentId: 't_2', registrationStatus: 'pending' },
    ],
  });

  const [legacy] = portal.registrations;
  assert.equal(legacy?.tournamentId, 't_1');
  assert.equal(legacy?.feeInr, 500);
  assert.equal(legacy?.createdAtIso, '2026-12-01T10:00:00.000Z');
  const feed = buildNotificationFeedFromPortal(portal, new Set());
  assert.match(feed[0]?.body ?? '', /Open.*CONFIRMED \(PAID_VERIFIED\)/);
  assert.match(feed[1]?.body ?? '', /PENDING \(UNKNOWN\)/);
});
