import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { CkcLogoHeader } from '@/components/CkcLogoHeader';
import { DashboardSnapshot } from '@/components/DashboardSnapshot';
import { GlassCard } from '@/components/GlassCard';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PastelOverviewCard } from '@/components/PastelOverviewCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import { useNotificationSummary, usePlayerPortal } from '@/hooks/usePortalData';
import { isStaffUser } from '@/permissions/rbac';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import { formatDateShort, getCountdownParts, getInitials } from '@/utils/format';

export default function PlayerHomeScreen() {
  const { palette } = useTheme();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const switchWorkspace = useAuthStore((s) => s.switchWorkspace);
  const { data: portal, isLoading, refetch, isRefetching } = usePlayerPortal();
  const { unreadCount } = useNotificationSummary(portal);

  const profile = portal?.profile ?? user;
  const staffCapable = isStaffUser(profile);

  const openTournaments = (portal?.tournaments ?? []).filter(
    (t) => !t.isArchived && t.status !== 'completed',
  );
  const featured = openTournaments[0] ?? portal?.tournaments?.[0];
  const countdown = featured
    ? getCountdownParts(featured.startDateIso ?? featured.startDate)
    : null;
  const nextPairing = portal?.livePairings?.[0];
  const mySeating = portal?.liveSeatingCards?.[0];
  const latestAnnouncements = (portal?.announcements ?? []).slice(0, 3);

  return (
    <ScreenShell
      refreshing={isRefetching}
      onRefresh={() => refetch()}
      bottomPadding={104}
    >
      <CkcLogoHeader
        size="sm"
        showTagline={false}
        rightSlot={
          <View style={styles.topActions}>
            {staffCapable ? (
              <Pressable
                onPress={() => {
                  switchWorkspace('staff');
                  router.replace('/(staff)');
                }}
                style={[
                  styles.staffChip,
                  { backgroundColor: palette.burgundySoft, borderColor: palette.borderGold },
                ]}
              >
                <Ionicons name="shield-checkmark-outline" size={14} color={palette.goldBright} />
                <Text style={[styles.staffChipText, { color: palette.text }]}>
                  Staff Ops
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              accessibilityLabel="Open notifications"
              onPress={() => router.push('/notifications')}
              style={[
                styles.bellBtn,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Ionicons name="notifications-outline" size={19} color={palette.text} />
              {unreadCount > 0 ? (
                <View style={[styles.badgeDot, { backgroundColor: palette.gold }]} />
              ) : null}
            </Pressable>
          </View>
        }
      />

      <OfflineBanner onRetry={() => refetch()} />

      <View style={styles.identityCard}>
        <View style={styles.identityRow}>
          {profile?.photoUrl ? (
            <Image source={{ uri: profile.photoUrl }} style={styles.avatarImg} />
          ) : (
            <View
              style={[
                styles.avatarFallback,
                { backgroundColor: palette.goldSoft, borderColor: palette.borderGold },
              ]}
            >
              <Text style={[styles.avatarInitials, { color: palette.goldBright }]}>
                {getInitials(profile?.fullName)}
              </Text>
            </View>
          )}
          <View style={styles.identityInfo}>
            <Text style={[styles.playerName, { color: palette.text }]} numberOfLines={1}>
              {profile?.firstName ? `Hey, ${profile.firstName}` : profile?.fullName || 'Player home'}
            </Text>
            <View style={styles.badgeRow}>
              <StatusPill label={profile?.ckcPlayerId || 'CKC ID Pending'} tone="gold" />
              {profile?.district ? (
                <Text style={[styles.districtText, { color: palette.textMuted }]}>
                  {profile.district}
                </Text>
              ) : null}
            </View>
          </View>
        </View>
      </View>

      {isLoading && !portal ? (
        <SkeletonBlock height={158} />
      ) : (
        <DashboardSnapshot
          title="Player snapshot"
          value={openTournaments.length}
          caption="Open events"
          metrics={[
            { label: 'Passes', value: portal?.registrations?.length ?? 0 },
            { label: 'Results', value: portal?.results?.length ?? 0 },
            { label: 'Alerts', value: unreadCount },
          ]}
          onPress={() => router.push('/(player)/tournaments')}
        />
      )}
      <View style={styles.overviewSection}>
        <View style={styles.overviewGrid}>
          <PastelOverviewCard
            value={openTournaments.length}
            label="Events"
            tone="lavender"
            onPress={() => router.push('/(player)/tournaments')}
          />
          <PastelOverviewCard
            value={unreadCount}
            label="Unread Alerts"
            tone="peach"
            onPress={() => router.push('/notifications')}
          />
          <PastelOverviewCard
            value={portal?.registrations?.length ?? 0}
            label="My Passes"
            tone="sky"
            onPress={() => router.push('/(player)/wallet')}
          />
          <PastelOverviewCard
            value={portal?.results?.length ?? 0}
            label="Results"
            tone="mint"
            onPress={() => router.push('/(player)/live')}
          />
        </View>
      </View>

      {/* My Match & Table Seating Card */}
      {mySeating ? (
        <GlassCard
          goldBorder
          onPress={() => router.push('/(player)/live')}
          style={{ backgroundColor: palette.burgundySoft }}
        >
          <View style={styles.liveHeader}>
            <StatusPill
              label={`${mySeating.tableCode || `Board ${mySeating.boardNumber}`} • R${mySeating.roundNumber}`}
              tone="gold"
            />
            <Text style={[styles.liveTap, { color: palette.goldBright }]}>
              {mySeating.color.toUpperCase()} PIECES →
            </Text>
          </View>
          <Text style={[styles.matchTitle, { color: palette.text }]}>
            {mySeating.tournamentTitle} — {mySeating.hallZone || mySeating.venue}
          </Text>
          <Text style={[styles.matchSub, { color: palette.textMuted }]}>
            Opponent: {mySeating.opponentName}
            {mySeating.opponentCkcId ? ` (${mySeating.opponentCkcId})` : ''}
            {'\n'}Board #{mySeating.boardNumber} • Status: {mySeating.matchStatus.replace(/_/g, ' ').toUpperCase()} • Result: {mySeating.result.toUpperCase()}
          </Text>
        </GlassCard>
      ) : nextPairing ? (
        <GlassCard
          goldBorder
          onPress={() => router.push('/(player)/live')}
          style={{ backgroundColor: palette.burgundySoft }}
        >
          <View style={styles.liveHeader}>
            <StatusPill label={`Live Board ${nextPairing.boardNumber}`} tone="info" />
            <Text style={[styles.liveTap, { color: palette.goldBright }]}>Open Live →</Text>
          </View>
          <Text style={[styles.matchTitle, { color: palette.text }]}>
            {nextPairing.whitePlayerName} vs {nextPairing.blackPlayerName ?? 'BYE'}
          </Text>
          <Text style={[styles.matchSub, { color: palette.textMuted }]}>
            Current result: {nextPairing.result.toUpperCase()}
          </Text>
        </GlassCard>
      ) : null}

      {/* Featured Tournament */}
      {featured ? (
        <GlassCard
          goldBorder
          onPress={() =>
            router.push({ pathname: '/tournament/[id]', params: { id: featured.id } })
          }
          style={styles.featuredCard}
        >
          <View style={styles.featuredTop}>
            <StatusPill label={featured.status} />
            {countdown ? (
              <Text style={[styles.countdown, { color: palette.gold }]}>
                {countdown.label}
              </Text>
            ) : null}
          </View>
          <Text style={[styles.featuredTitle, { color: palette.text }]}>
            {featured.title}
          </Text>
          <Text style={[styles.featuredMeta, { color: palette.textMuted }]}>
            {featured.venue} • {featured.startDateLabel || formatDateShort(featured.startDateIso ?? featured.startDate)}
          </Text>
          <SpringButton
            title="View Categories"
            onPress={() =>
              router.push({ pathname: '/tournament/[id]', params: { id: featured.id } })
            }
          />
        </GlassCard>
      ) : null}

      {/* Quick Access */}
      <Text style={[styles.sectionHeader, { color: palette.text }]}>Quick Access</Text>
      <View style={styles.quickGrid}>
        <GlassCard
          style={styles.quickTile}
          onPress={() => router.push('/(player)/wallet')}
        >
          <Ionicons name="qr-code-outline" size={24} color={palette.gold} />
          <Text style={[styles.quickTitle, { color: palette.text }]}>Entry Wallet</Text>
        </GlassCard>

        <GlassCard
          style={styles.quickTile}
          onPress={() => router.push('/player/academy')}
        >
          <Ionicons name="school-outline" size={24} color={palette.gold} />
          <Text style={[styles.quickTitle, { color: palette.text }]}>CKC Academy</Text>
          <Text style={[styles.quickSub, { color: palette.textMuted }]}>
            {portal?.academyPuzzleScore ?? 0} Tactics XP
          </Text>
        </GlassCard>

        <GlassCard
          style={styles.quickTile}
          onPress={() => router.push('/verify')}
        >
          <Ionicons name="shield-checkmark-outline" size={24} color={palette.gold} />
          <Text style={[styles.quickTitle, { color: palette.text }]}>Verify ID</Text>
        </GlassCard>

        <GlassCard
          style={styles.quickTile}
          onPress={() => router.push('/support/contact')}
        >
          <Ionicons name="chatbubbles-outline" size={24} color={palette.gold} />
          <Text style={[styles.quickTitle, { color: palette.text }]}>Club Support</Text>
          <Text style={[styles.quickSub, { color: palette.textMuted }]}>Ask CKC Desk</Text>
        </GlassCard>
      </View>

      {/* Announcements */}
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionHeader, { color: palette.text }]}>Club Notices</Text>
        <Pressable onPress={() => router.push('/notifications')}>
          <Text style={[styles.seeAll, { color: palette.gold }]}>View Inbox</Text>
        </Pressable>
      </View>

      {latestAnnouncements.length === 0 ? (
        <GlassCard>
          <Text style={[styles.emptyText, { color: palette.textMuted }]}>
            No new announcements right now. Check back before round start.
          </Text>
        </GlassCard>
      ) : (
        latestAnnouncements.map((item) => (
          <GlassCard key={item.id} style={styles.noticeCard}>
            <View style={styles.noticeTop}>
              <Text style={[styles.noticeTitle, { color: palette.text }]} numberOfLines={1}>
                {item.title}
              </Text>
              <Text style={[styles.noticeDate, { color: palette.textSubtle }]}>
                {formatDateShort(item.createdAtIso)}
              </Text>
            </View>
            <Text style={[styles.noticeBody, { color: palette.textMuted }]}>
              {item.message}
            </Text>
          </GlassCard>
        ))
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  staffChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  staffChipText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  bellBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeDot: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 8,
    height: 8,
    borderRadius: 99,
  },
  identityCard: {
    paddingVertical: 8,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarImg: {
    width: 58,
    height: 58,
    borderRadius: 29,
  },
  avatarFallback: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontSize: 20,
    fontWeight: '800',
  },
  identityInfo: {
    flex: 1,
    gap: 4,
  },
  playerName: {
    fontSize: 31,
    fontWeight: '800',
    letterSpacing: -1.3,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  districtText: {
    fontSize: 12,
    fontWeight: '600',
  },
  liveHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  liveTap: {
    fontSize: 12,
    fontWeight: '700',
  },
  matchTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  matchSub: {
    fontSize: 12.5,
    marginTop: 2,
  },
  featuredCard: {
    gap: 10,
  },
  featuredTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  countdown: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  featuredTitle: {
    fontSize: 19,
    fontWeight: '800',
  },
  featuredMeta: {
    fontSize: 13,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  sectionHeader: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  overviewSection: {
    gap: 10,
  },
  overviewGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  seeAll: {
    fontSize: 13,
    fontWeight: '700',
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  quickTile: {
    width: '48.2%',
    gap: 6,
  },
  quickTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  quickSub: {
    fontSize: 12,
  },
  noticeCard: {
    gap: 6,
  },
  noticeTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  noticeTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    flex: 1,
  },
  noticeDate: {
    fontSize: 11.5,
  },
  noticeBody: {
    fontSize: 13,
    lineHeight: 19,
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 6,
  },
});
