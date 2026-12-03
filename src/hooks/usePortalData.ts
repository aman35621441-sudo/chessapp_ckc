import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { ckcApi } from '@/services/apiClient';
import {
  buildNotificationFeedFromPortal,
  getReadNotificationIds,
} from '@/services/notifications';
import {
  loadOwnerPortalCache,
  saveOwnerPortalCache,
} from '@/services/offlineCache';
import { useAuthStore } from '@/state/authStore';
import type { PlayerPortalResponse } from '@/types/api';

export function usePlayerPortal() {
  const user = useAuthStore((s) => s.user);
  const tokenPresent = useAuthStore((s) => s.tokenPresent);

  return useQuery<PlayerPortalResponse>({
    queryKey: ['player-portal', user?.id ?? 'anon'],
    enabled: Boolean(user && tokenPresent),
    queryFn: async () => {
      try {
        const fresh = await ckcApi.getPlayerPortal();
        if (user?.id) {
          await saveOwnerPortalCache(user.id, fresh);
        }
        return fresh;
      } catch (err) {
        if (user?.id) {
          const cached = await loadOwnerPortalCache(user.id);
          if (cached?.data) {
            return cached.data;
          }
        }
        throw err;
      }
    },
    staleTime: 25_000,
  });
}

export function usePublicTournaments() {
  return useQuery({
    queryKey: ['public-tournaments'],
    queryFn: async () => {
      const res = await ckcApi.getTournaments();
      return res.tournaments ?? [];
    },
    staleTime: 60_000,
  });
}

export function useNotificationSummary(portal?: PlayerPortalResponse | null) {
  const readQuery = useQuery({
    queryKey: ['notification-read-ids'],
    queryFn: async () => Array.from(await getReadNotificationIds()),
    staleTime: 10_000,
  });

  const feed = useMemo(() => {
    const readSet = new Set(readQuery.data ?? []);
    return buildNotificationFeedFromPortal(portal, readSet);
  }, [portal, readQuery.data]);

  const unreadCount = useMemo(
    () => feed.filter((item) => !item.read).length,
    [feed],
  );

  return { feed, unreadCount, refetchReads: readQuery.refetch };
}
