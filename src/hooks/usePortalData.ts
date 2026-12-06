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
import { normalizePlayerPortal } from '@/utils/playerPortal';

export function usePlayerPortal() {
  const user = useAuthStore((s) => s.user);
  const tokenPresent = useAuthStore((s) => s.tokenPresent);

  return useQuery<PlayerPortalResponse>({
    queryKey: ['player-portal', user?.id ?? 'anon'],
    enabled: Boolean(user && tokenPresent),
    queryFn: async () => {
      try {
        const fresh = normalizePlayerPortal(await ckcApi.getPlayerPortal());
        if (user?.id) {
          await saveOwnerPortalCache(user.id, fresh);
        }
        return fresh;
      } catch (err) {
        if (user?.id) {
          const cached = await loadOwnerPortalCache(user.id);
          if (cached?.data) {
            return normalizePlayerPortal(cached.data);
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
  const user = useAuthStore((s) => s.user);
  const readQuery = useQuery({
    queryKey: ['notification-read-ids'],
    queryFn: async () => Array.from(await getReadNotificationIds()),
    staleTime: 10_000,
  });

  const serverInboxQuery = useQuery({
    queryKey: ['app-notifications', user?.id ?? 'anon'],
    enabled: Boolean(user),
    queryFn: () => ckcApi.getAppNotifications(),
    staleTime: 20_000,
  });

  const feed = useMemo(() => {
    const readSet = new Set(readQuery.data ?? []);
    const portalItems = buildNotificationFeedFromPortal(portal, readSet);
    const serverItems = (serverInboxQuery.data?.notifications ?? []).map((n) => ({
      id: n.id,
      title: n.title,
      body: n.message,
      category: n.category as never,
      imageUrl: n.imageUrl ?? null,
      destinationScreen: n.destinationScreen ?? null,
      deepLink: n.deepLink ?? null,
      isServerPush: true,
      createdAtIso: n.createdAtIso,
      read: n.isRead || readSet.has(n.id),
    }));
    return [...serverItems, ...portalItems].sort((a, b) =>
      a.createdAtIso < b.createdAtIso ? 1 : -1,
    );
  }, [portal, readQuery.data, serverInboxQuery.data?.notifications]);

  const unreadCount = useMemo(
    () => feed.filter((item) => !item.read).length,
    [feed],
  );

  return {
    feed,
    unreadCount,
    preferences: serverInboxQuery.data?.preferences ?? null,
    registeredDeviceCount: serverInboxQuery.data?.registeredDeviceCount ?? 0,
    refetchInbox: serverInboxQuery.refetch,
    refetchReads: readQuery.refetch,
  };
}
