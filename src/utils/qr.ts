import type { TournamentRegistration } from '@/types/api';

/**
 * Generates an opaque entry-pass QR payload for tournament check-in.
 * Deliberately excludes PII such as phone numbers, Aadhaar, email, or home address.
 */
export function buildEntryPassQrValue(registration: Pick<TournamentRegistration, 'id' | 'tournamentId' | 'ckcPlayerId'>): string {
  return JSON.stringify({
    v: 1,
    type: 'ckc_entry_pass',
    regId: registration.id,
    tid: registration.tournamentId,
    ...(registration.ckcPlayerId ? { cid: registration.ckcPlayerId } : {}),
  });
}

export function buildMembershipQrValue(ckcPlayerId: string): string {
  return `https://www.chessknightclub.in/verify?player=${encodeURIComponent(ckcPlayerId.trim().toUpperCase())}`;
}

export interface ParsedCheckInScan {
  kind: 'table' | 'registration' | 'player' | 'certificate' | 'unknown';
  query: string;
  tournamentId?: string;
}

const CKC_PLAYER_ID_RE = /\bCKC-[A-Z0-9-]{4,24}\b/i;

export function parseCheckInScanPayload(rawValue: string): ParsedCheckInScan {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { kind: 'unknown', query: '' };
  }

  if (trimmed.startsWith('ckc:table:')) {
    const parts = trimmed.split(':');
    return {
      kind: 'table',
      query: trimmed,
      tournamentId: parts[2] || undefined,
    };
  }
  if (/tbl_[a-zA-Z0-9_-]+/i.test(trimmed)) {
    return { kind: 'table', query: trimmed };
  }

  // Structured JSON entry pass
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      if (typeof parsed.regId === 'string' && parsed.regId.trim()) {
        return {
          kind: 'registration',
          query: parsed.regId.trim(),
          tournamentId:
            typeof parsed.tid === 'string' && parsed.tid.trim()
              ? parsed.tid.trim()
              : undefined,
        };
      }
      if (typeof parsed.cid === 'string' && parsed.cid.trim()) {
        return {
          kind: 'player',
          query: parsed.cid.trim().toUpperCase(),
        };
      }
    } catch {
      // Fall through to URL/plain-text parsers.
    }
  }

  // CKC verification URL
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      const certCode =
        url.searchParams.get('code') ?? url.searchParams.get('certificate');
      if (certCode) {
        return { kind: 'certificate', query: certCode.trim() };
      }
      const playerParam =
        url.searchParams.get('player') ?? url.searchParams.get('ckcId');
      if (playerParam) {
        return { kind: 'player', query: playerParam.trim().toUpperCase() };
      }
      const regParam = url.searchParams.get('regId') ?? url.searchParams.get('registrationId');
      if (regParam) {
        return {
          kind: 'registration',
          query: regParam.trim(),
          tournamentId: url.searchParams.get('tid') ?? undefined,
        };
      }
    } catch {
      // Fall through.
    }
  }

  // Direct Registration ID
  if (/^reg[_-]/i.test(trimmed) || /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(trimmed)) {
    return { kind: 'registration', query: trimmed };
  }

  // Direct CKC Player ID
  const ckcMatch = trimmed.match(CKC_PLAYER_ID_RE);
  if (ckcMatch) {
    return { kind: 'player', query: ckcMatch[0].toUpperCase() };
  }

  return { kind: 'registration', query: trimmed };
}
