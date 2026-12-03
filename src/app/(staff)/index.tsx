import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CkcLogoHeader } from '@/components/CkcLogoHeader';
import { GlassCard } from '@/components/GlassCard';
import { OfflineBanner } from '@/components/OfflineBanner';
import { ScreenShell } from '@/components/ScreenShell';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { StatusPill } from '@/components/StatusPill';
import { getStaffCapabilities } from '@/permissions/rbac';
import { ckcApi } from '@/services/apiClient';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import { formatDateShort, formatInr } from '@/utils/format';

export default function StaffOperationsOverviewScreen() {
  const { palette } = useTheme();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const switchWorkspace = useAuthStore((s) => s.switchWorkspace);
  const caps = getStaffCapabilities(user);

  const overviewQuery = useQuery({
    queryKey: ['admin-overview', user?.id ?? 'staff'],
    enabled: caps.canViewOverview,
    queryFn: () => ckcApi.getAdminOverview(),
  });

  const metrics = overviewQuery.data?.metrics ?? {};

  return (
    <ScreenShell
      refreshing={overviewQuery.isRefetching}
      onRefresh={() => overviewQuery.refetch()}
      bottomPadding={104}
    >
      <CkcLogoHeader
        size="sm"
        subtitle="Operations Desk"
        rightSlot={
          <Pressable
            onPress={() => {
              switchWorkspace('player');
              router.replace('/(player)');
            }}
            style={[
              styles.switchBtn,
              { backgroundColor: palette.goldSoft, borderColor: palette.borderGold },
            ]}
          >
            <Ionicons name="swap-horizontal" size={14} color={palette.goldBright} />
            <Text style={[styles.switchText, { color: palette.goldBright }]}>
              Player View
            </Text>
          </Pressable>
        }
      />

      <OfflineBanner onRetry={() => overviewQuery.refetch()} />

      <GlassCard goldBorder style={styles.staffCard}>
        <View style={styles.staffTop}>
          <StatusPill label={user?.role || 'Staff'} tone="gold" />
          {user?.designation ? (
            <Text style={[styles.designation, { color: palette.textMuted }]}>
              {user.designation}
            </Text>
          ) : null}
        </View>
        <Text style={[styles.staffName, { color: palette.text }]}>
          {user?.fullName || 'Tournament Official'}
        </Text>
        <Text style={[styles.staffMeta, { color: palette.textMuted }]}>
          Active Permissions: {user?.panelPermissions?.join(', ') || 'Role Default'}
        </Text>
      </GlassCard>

      {overviewQuery.isLoading && !overviewQuery.data ? (
        <SkeletonBlock height={120} />
      ) : (
        <View style={styles.kpiGrid}>
          <GlassCard style={styles.kpiTile}>
            <Text style={[styles.kpiValue, { color: palette.goldBright }]}>
              {metrics.totalPlayers ?? 0}
            </Text>
            <Text style={[styles.kpiLabel, { color: palette.textMuted }]}>Players</Text>
          </GlassCard>
          <GlassCard style={styles.kpiTile}>
            <Text style={[styles.kpiValue, { color: palette.goldBright }]}>
              {metrics.totalRegistrations ?? 0}
            </Text>
            <Text style={[styles.kpiLabel, { color: palette.textMuted }]}>Entries</Text>
          </GlassCard>
          <GlassCard style={styles.kpiTile}>
            <Text style={[styles.kpiValue, { color: palette.success }]}>
              {metrics.checkedInCount ?? 0}
            </Text>
            <Text style={[styles.kpiLabel, { color: palette.textMuted }]}>Checked In</Text>
          </GlassCard>
          {caps.canViewFinance ? (
            <GlassCard style={styles.kpiTile}>
              <Text style={[styles.kpiValue, { color: palette.goldBright }]}>
                {formatInr(metrics.totalRevenueInr ?? 0)}
              </Text>
              <Text style={[styles.kpiLabel, { color: palette.textMuted }]}>Revenue</Text>
            </GlassCard>
          ) : (
            <GlassCard style={styles.kpiTile}>
              <Text style={[styles.kpiValue, { color: palette.goldBright }]}>
                {metrics.activeTournaments ?? 0}
              </Text>
              <Text style={[styles.kpiLabel, { color: palette.textMuted }]}>Events</Text>
            </GlassCard>
          )}
        </View>
      )}

      <Text style={[styles.secHead, { color: palette.text }]}>Desk Shortcuts</Text>
      <View style={styles.actionsGrid}>
        {caps.canScanCheckIn ? (
          <GlassCard
            goldBorder
            style={styles.actionTile}
            onPress={() => router.push('/(staff)/scanner')}
          >
            <Ionicons name="scan-outline" size={24} color={palette.goldBright} />
            <Text style={[styles.actionTitle, { color: palette.text }]}>
              QR Check-In Desk
            </Text>
            <Text style={[styles.actionSub, { color: palette.textMuted }]}>
              Gate entry pass scanner
            </Text>
          </GlassCard>
        ) : null}

        {caps.canManageRounds ? (
          <GlassCard
            goldBorder
            style={styles.actionTile}
            onPress={() => router.push('/(staff)/rounds')}
          >
            <Ionicons name="git-network-outline" size={24} color={palette.goldBright} />
            <Text style={[styles.actionTitle, { color: palette.text }]}>
              Pairings &amp; Results
            </Text>
            <Text style={[styles.actionSub, { color: palette.textMuted }]}>
              Arbiter round control
            </Text>
          </GlassCard>
        ) : null}

        {caps.canManageRegistrations ? (
          <GlassCard
            style={styles.actionTile}
            onPress={() => router.push('/(staff)/players')}
          >
            <Ionicons name="people-outline" size={24} color={palette.gold} />
            <Text style={[styles.actionTitle, { color: palette.text }]}>
              Roster &amp; Payments
            </Text>
            <Text style={[styles.actionSub, { color: palette.textMuted }]}>
              Approve &amp; verify entries
            </Text>
          </GlassCard>
        ) : null}

        <GlassCard style={styles.actionTile} onPress={() => router.push('/(staff)/more')}>
          <Ionicons name="layers-outline" size={24} color={palette.gold} />
          <Text style={[styles.actionTitle, { color: palette.text }]}>
            Notices, Finance &amp; Logs
          </Text>
          <Text style={[styles.actionSub, { color: palette.textMuted }]}>
            Role-gated tools
          </Text>
        </GlassCard>
      </View>

      <Text style={[styles.secHead, { color: palette.text }]}>
        Recent Tournament Entries
      </Text>
      {(overviewQuery.data?.recentRegistrations ?? []).slice(0, 6).map((reg) => (
        <GlassCard key={reg.id} style={styles.recentCard}>
          <View style={styles.recentTop}>
            <Text style={[styles.recentName, { color: palette.text }]}>
              {reg.playerName}
            </Text>
            <StatusPill label={reg.registrationStatus} />
          </View>
          <Text style={[styles.recentMeta, { color: palette.textMuted }]}>
            {reg.categoryName || reg.categoryId} • Pay: {reg.paymentStatus} •{' '}
            {formatDateShort(reg.createdAtIso)}
          </Text>
        </GlassCard>
      ))}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  switchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  switchText: { fontSize: 11.5, fontWeight: '800' },
  staffCard: { gap: 6 },
  staffTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  designation: { fontSize: 12.5, fontWeight: '600' },
  staffName: { fontSize: 19, fontWeight: '800' },
  staffMeta: { fontSize: 12 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiTile: { width: '48.2%', alignItems: 'center', paddingVertical: 14 },
  kpiValue: { fontSize: 21, fontWeight: '900' },
  kpiLabel: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  secHead: { fontSize: 16, fontWeight: '800', marginTop: 4 },
  actionsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  actionTile: { width: '48.2%', gap: 6 },
  actionTitle: { fontSize: 14.5, fontWeight: '800' },
  actionSub: { fontSize: 12 },
  recentCard: { gap: 4 },
  recentTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  recentName: { fontSize: 14.5, fontWeight: '800', flex: 1 },
  recentMeta: { fontSize: 12 },
});
