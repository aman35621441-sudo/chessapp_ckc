import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import { useNotificationSummary, usePlayerPortal } from '@/hooks/usePortalData';
import { isStaffUser } from '@/permissions/rbac';
import { ckcApi } from '@/services/apiClient';
import {
  markAllNotificationsRead,
  markNotificationAsRead,
  registerDevicePushToken,
} from '@/services/notifications';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import { formatDateTime } from '@/utils/format';

export default function NotificationsInboxScreen() {
  const { palette } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const { data: portal, refetch, isRefetching } = usePlayerPortal();
  const { feed, unreadCount, preferences, registeredDeviceCount, refetchInbox } =
    useNotificationSummary(portal);
  const [showPrefs, setShowPrefs] = useState(false);

  const handleOpenOrMark = async (item: (typeof feed)[number] & {
    isServerPush?: boolean;
    destinationScreen?: string | null;
    deepLink?: string | null;
  }) => {
    if (item.isServerPush) {
      await ckcApi.markAppNotificationRead(item.id).catch(() => undefined);
      queryClient.invalidateQueries({ queryKey: ['app-notifications'] });
    }
    await markNotificationAsRead(item.id);
    queryClient.invalidateQueries({ queryKey: ['notification-read-ids'] });

    const dest = String(item.destinationScreen || item.deepLink || '').trim();
    if (dest && dest.startsWith('/') && dest !== '/notifications') {
      if (dest.startsWith('/(staff)') && !isStaffUser(user)) return;
      router.push(dest as never);
    }
  };

  const handleMarkAll = async () => {
    await markAllNotificationsRead(feed.map((i) => i.id));
    if (user) {
      await ckcApi.markAllAppNotificationsRead().catch(() => undefined);
      queryClient.invalidateQueries({ queryKey: ['app-notifications'] });
    }
    queryClient.invalidateQueries({ queryKey: ['notification-read-ids'] });
  };

  const togglePref = async (
    key: 'tournaments' | 'pairings' | 'payments' | 'certificates' | 'staffAnnouncements' | 'general',
    value: boolean,
  ) => {
    await ckcApi.saveNotificationPreferences({ [key]: value }).catch(() => undefined);
    queryClient.invalidateQueries({ queryKey: ['app-notifications'] });
  };

  return (
    <ScreenShell
      showBack
      title="Notifications"
      subtitle={`${unreadCount} unread updates • ${registeredDeviceCount} active push device(s)`}
      refreshing={isRefetching}
      onRefresh={() => {
        refetch();
        refetchInbox();
      }}
    >
      <View style={styles.topBtns}>
        {feed.length > 0 && unreadCount > 0 ? (
          <View style={styles.flex}>
            <SpringButton
              title="Mark All as Read"
              variant="outline"
              onPress={handleMarkAll}
            />
          </View>
        ) : null}
        <View style={styles.flex}>
          <SpringButton
            title={showPrefs ? 'Hide Preferences' : 'Preferences & Sync'}
            variant="ghost"
            onPress={() => setShowPrefs((v) => !v)}
          />
        </View>
      </View>

      {showPrefs ? (
        <GlassCard goldBorder style={styles.card}>
          <Text style={[styles.title, { color: palette.text }]}>
            Notification Category Preferences
          </Text>
          {(
            [
              ['tournaments', 'Tournaments & Results'],
              ['pairings', 'Round Pairings & Seating Alerts'],
              ['payments', 'Fee & Offline Payment Receipts'],
              ['certificates', 'Official Certificate Issuance'],
              ['general', 'General Club & App Updates'],
              ...(isStaffUser(user) ? [['staffAnnouncements', 'Staff Desk Alerts'] as const] : []),
            ] as readonly (readonly [
              'tournaments' | 'pairings' | 'payments' | 'certificates' | 'staffAnnouncements' | 'general',
              string,
            ])[]
          ).map(([key, label]) => (
            <View key={key} style={styles.prefRow}>
              <Text style={[styles.body, { color: palette.text }]}>{label}</Text>
              <Switch
                value={preferences ? Boolean(preferences[key]) : true}
                onValueChange={(val) => togglePref(key, val)}
                trackColor={{ false: palette.surfaceHighlight, true: palette.gold }}
              />
            </View>
          ))}
          <SpringButton
            title="Re-Sync Push Token With Server"
            variant="outline"
            onPress={async () => {
              await registerDevicePushToken(false);
              refetchInbox();
            }}
          />
        </GlassCard>
      ) : null}

      {feed.length === 0 ? (
        <GlassCard>
          <Text style={[styles.empty, { color: palette.textMuted }]}>
            Your CKC notification inbox is empty. Custom push alerts, pairings, confirmations, and announcements will appear here automatically.
          </Text>
        </GlassCard>
      ) : (
        feed.map((item) => {
          const rich = item as typeof item & {
            imageUrl?: string | null;
            destinationScreen?: string | null;
          };
          return (
            <GlassCard
              key={item.id}
              goldBorder={!item.read}
              onPress={() => handleOpenOrMark(item)}
              style={styles.card}
            >
              <View style={styles.top}>
                <StatusPill
                  label={String(item.category).replace(/_/g, ' ')}
                  tone={item.read ? 'neutral' : 'gold'}
                />
                <Text style={[styles.date, { color: palette.textSubtle }]}>
                  {formatDateTime(item.createdAtIso)}
                </Text>
              </View>
              <Text style={[styles.title, { color: palette.text }]}>{item.title}</Text>
              <Text style={[styles.body, { color: palette.textMuted }]}>{item.body}</Text>
              {rich.imageUrl ? (
                <Image
                  source={{ uri: rich.imageUrl }}
                  style={styles.bannerImg}
                  resizeMode="cover"
                />
              ) : null}
              {rich.destinationScreen && rich.destinationScreen !== '/notifications' ? (
                <Pressable onPress={() => handleOpenOrMark(item)}>
                  <Text style={[styles.tapHint, { color: palette.goldBright }]}>
                    Open linked screen -&gt;
                  </Text>
                </Pressable>
              ) : null}
            </GlassCard>
          );
        })
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  topBtns: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  empty: { textAlign: 'center', fontSize: 13.5, paddingVertical: 14 },
  card: { gap: 8 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  date: { fontSize: 11 },
  title: { fontSize: 15, fontWeight: '800' },
  body: { fontSize: 13, lineHeight: 19 },
  bannerImg: { width: '100%', height: 130, borderRadius: 12, marginTop: 4 },
  tapHint: { fontSize: 12, fontWeight: '800', marginTop: 2 },
});
