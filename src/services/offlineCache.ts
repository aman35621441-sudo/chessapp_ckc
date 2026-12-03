import AsyncStorage from '@react-native-async-storage/async-storage';

import type { PlayerPortalResponse, TournamentDraftPayload } from '@/types/api';
import { sanitizeDraftFields } from '@/utils/format';

const CACHE_PREFIX = 'ckc.cache.v1.';
const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;

interface CachedEntry<T> {
  savedAtMs: number;
  data: T;
}

function buildOwnerKey(userId: string, suffix: string): string {
  const safeId = userId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${CACHE_PREFIX}user_${safeId}.${suffix}`;
}

export async function saveOwnerPortalCache(
  userId: string,
  portal: PlayerPortalResponse,
): Promise<void> {
  // Store only verified pass/portal summaries; omit raw Aadhaar/private document blobs.
  const sanitizedProfile = {
    ...portal.profile,
    aadhaarMasked: portal.profile.aadhaarMasked,
  };
  const payload: CachedEntry<PlayerPortalResponse> = {
    savedAtMs: Date.now(),
    data: {
      ...portal,
      profile: sanitizedProfile,
    },
  };
  try {
    await AsyncStorage.setItem(buildOwnerKey(userId, 'portal'), JSON.stringify(payload));
  } catch {
    // Non-fatal offline cache write error.
  }
}

export async function loadOwnerPortalCache(
  userId: string,
): Promise<{ data: PlayerPortalResponse; savedAtMs: number } | null> {
  try {
    const raw = await AsyncStorage.getItem(buildOwnerKey(userId, 'portal'));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedEntry<PlayerPortalResponse>;
    if (!parsed || typeof parsed.savedAtMs !== 'number' || !parsed.data) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function saveSafeLocalDraft(
  userId: string | 'guest',
  tournamentId: string,
  draft: TournamentDraftPayload,
): Promise<void> {
  const safeDraft = sanitizeDraftFields({
    ...draft,
    updatedAtIso: new Date().toISOString(),
  });
  const entry: CachedEntry<Partial<TournamentDraftPayload>> = {
    savedAtMs: Date.now(),
    data: safeDraft,
  };
  const safeTid = tournamentId.replace(/[^a-zA-Z0-9_-]/g, '_');
  try {
    await AsyncStorage.setItem(
      buildOwnerKey(userId, `draft_${safeTid}`),
      JSON.stringify(entry),
    );
  } catch {
    // Ignore storage write errors.
  }
}

export async function loadSafeLocalDraft(
  userId: string | 'guest',
  tournamentId: string,
): Promise<Partial<TournamentDraftPayload> | null> {
  const safeTid = tournamentId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const key = buildOwnerKey(userId, `draft_${safeTid}`);
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedEntry<Partial<TournamentDraftPayload>>;
    if (!parsed || typeof parsed.savedAtMs !== 'number') return null;
    if (Date.now() - parsed.savedAtMs > DRAFT_TTL_MS) {
      await AsyncStorage.removeItem(key);
      return null;
    }
    return sanitizeDraftFields(parsed.data);
  } catch {
    return null;
  }
}

export async function clearSafeLocalDraft(
  userId: string | 'guest',
  tournamentId: string,
): Promise<void> {
  const safeTid = tournamentId.replace(/[^a-zA-Z0-9_-]/g, '_');
  try {
    await AsyncStorage.removeItem(buildOwnerKey(userId, `draft_${safeTid}`));
  } catch {
    // Ignore delete failures.
  }
}

export async function clearAllUserCaches(userId: string): Promise<void> {
  try {
    const allKeys = await AsyncStorage.getAllKeys();
    const ownerPrefix = buildOwnerKey(userId, '');
    const toRemove = allKeys.filter((k) => k.startsWith(ownerPrefix));
    if (toRemove.length > 0) {
      await AsyncStorage.multiRemove(toRemove);
    }
  } catch {
    // Ignore cleanup errors.
  }
}
