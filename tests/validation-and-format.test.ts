import assert from 'node:assert/strict';
import test from 'node:test';

import { formatInr, getCountdownParts, getInitials } from '../src/utils/format.ts';
import {
  inquirySchema,
  signInSchema,
  signUpProfileSchema,
  tournamentRegistrationSchema,
} from '../src/validation/schemas.ts';

test('validation schemas accept valid payloads and reject invalid or short inputs', () => {
  assert.equal(
    signInSchema.safeParse({ identifier: 'player@ckc.in', password: 'password123' }).success,
    true,
  );
  assert.equal(
    signInSchema.safeParse({ identifier: 'a', password: '123' }).success,
    false,
  );

  assert.equal(
    inquirySchema.safeParse({
      name: 'Aman',
      email: 'aman@example.com',
      inquiryType: 'General Inquiry',
      message: 'Need tournament schedule info.',
    }).success,
    true,
  );
  assert.equal(
    inquirySchema.safeParse({
      name: 'A',
      email: 'invalid-email',
      inquiryType: 'General Inquiry',
      message: 'hi',
    }).success,
    false,
  );

  assert.equal(
    tournamentRegistrationSchema.safeParse({
      tournamentId: 'mind-masters-open-s2',
      categoryId: 'open',
      playerName: 'Rohan Gupta',
      email: 'rohan@example.com',
      phone: '9876543210',
      city: 'Agra',
      preferredPaymentGateway: 'razorpay',
    }).success,
    true,
  );

  assert.equal(
    signUpProfileSchema.safeParse({
      firstName: 'Rohan',
      lastName: 'Gupta',
      password: 'Password123',
      phone: '9876543210',
      dateOfBirth: '2008-03-10',
      district: 'Firozabad',
      state: 'Uttar Pradesh',
      address: 'Main Market, Firozabad',
      agreedToClubTerms: true,
    }).success,
    true,
  );
});

test('formatting helpers return clean INR strings, initials, and future countdowns', () => {
  assert.match(formatInr(500), /500/);
  assert.equal(getInitials('Aman Kumar'), 'AK');
  assert.equal(getInitials('Prince'), 'PR');

  const tomorrowIso = new Date(Date.now() + 26 * 3600 * 1000).toISOString();
  const countdown = getCountdownParts(tomorrowIso);
  assert.equal(countdown.isPast, false);
  assert.equal(countdown.days >= 1, true);
});
