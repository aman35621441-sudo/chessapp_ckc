import { useQueryClient } from '@tanstack/react-query';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import { useNotificationSummary, usePlayerPortal } from '@/hooks/usePortalData';
import {
  markAllNotificationsRead,
  markNotificationAsRead,
} from '@/services/notifications';
import { useTheme } from '@/theme/ThemeProvider';
import { formatDateTime } from '@/utils/format';

export default function NotificationsInboxScreen() {
  const { palette } = useTheme();
  const queryClient = useQueryClient();
  const { data: portal, refetch, isRefetching } = usePlayerPortal();
  const { feed, unreadCount } = useNotificationSummary(portal);

  const handleMarkOne = async (id: string) => {
    await markNotificationAsRead(id);
    queryClient.invalidateQueries({ queryKey: ['notification-read-ids'] });
  };

  const handleMarkAll = async () => {
    await markAllNotificationsRead(feed.map((i) => i.id));
    queryClient.invalidateQueries({ queryKey: ['notification-read-ids'] });
  };

  return (
    <ScreenShell
      showBack
      title="Notifications"
      subtitle={`${unreadCount} unread club updates`}
      refreshing={isRefetching}
      onRefresh={() => refetch()}
    >
      {feed.length > 0 && unreadCount > 0 ? (
        <SpringButton
          title="Mark All as Read"
          variant="outline"
          onPress={handleMarkAll}
        />
      ) : null}

      {feed.length === 0 ? (
        <GlassCard>
          <Text style={[styles.empty, { color: palette.textMuted }]}>
            Your CKC notification inbox is empty. Pairings, confirmations, and announcements will appear here automatically.
          </Text>
        </GlassCard>
      ) : (
        feed.map((item) => (
          <GlassCard
            key={item.id}
            goldBorder={!item.read}
            onPress={() => handleMarkOne(item.id)}
            style={styles.card}
          >
            <View style={styles.top}>
              <StatusPill label={item.category} tone={item.read ? 'neutral' : 'gold'} />
              <Text style={[styles.date, { color: palette.textSubtle }]}>
                {formatDateTime(item.createdAtIso)}
              </Text>
            </View>
            <Text style={[styles.title, { color: palette.text }]}>{item.title}</Text>
            <Text style={[styles.body, { color: palette.textMuted }]}>{item.body}</Text>
          </GlassCard>
        ))
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  empty: { textAlign: 'center', fontSize: 13.5, paddingVertical: 14 },
  card: { gap: 6 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  date: { fontSize: 11 },
  title: { fontSize: 15, fontWeight: '800' },
  body: { fontSize: 13, lineHeight: 19 },
});
