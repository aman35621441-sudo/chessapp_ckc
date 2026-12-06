import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useRef } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { CkcLogoHeader } from '@/components/CkcLogoHeader';
import { DashboardSnapshot } from '@/components/DashboardSnapshot';
import { GlassCard } from '@/components/GlassCard';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PastelOverviewCard } from '@/components/PastelOverviewCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import { usePublicTournaments } from '@/hooks/usePortalData';
import { ckcApi } from '@/services/apiClient';
import { useAppControlStore } from '@/state/appControlStore';
import { useTheme } from '@/theme/ThemeProvider';
import { formatDateShort } from '@/utils/format';

export default function PublicClubHomeScreen() {
  const { palette } = useTheme();
  const router = useRouter();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const announcementsOffset = useRef(0);
  const control = useAppControlStore((s) => s.control);
  const { data: tournaments = [], refetch: refetchTournaments, isRefetching, isLoading } =
    usePublicTournaments();

  const announcementsQuery = useQuery({
    queryKey: ['public-announcements'],
    queryFn: () => ckcApi.getAnnouncements(),
  });
  const blogQuery = useQuery({
    queryKey: ['public-blog'],
    queryFn: () => ckcApi.getBlogArticles(),
  });

  const upcoming = tournaments[0];
  const articles = (blogQuery.data?.articles ?? []).slice(0, 3);
  const featuredArticle = articles[0];
  const notices = announcementsQuery.data?.announcements ?? [];

  return (
    <ScreenShell
      scrollRef={scrollRef}
      refreshing={isRefetching}
      onRefresh={() => {
        refetchTournaments();
        announcementsQuery.refetch();
        blogQuery.refetch();
      }}
      bottomPadding={104}
    >
      <CkcLogoHeader
        size="sm"
        showTagline={false}
        rightSlot={
          <Pressable
            onPress={() => router.push('/auth/sign-in')}
            style={[
              styles.loginPill,
              { backgroundColor: palette.goldSoft, borderColor: palette.borderGold },
            ]}
          >
            <Text style={[styles.loginText, { color: palette.goldBright }]}>Sign In</Text>
          </Pressable>
        }
      />

      <OfflineBanner onRetry={() => refetchTournaments()} />

      <View style={styles.intro}>
        <Text accessibilityRole="header" style={[styles.heroTitle, { color: palette.text }]}>
          {control.heroTitle}
        </Text>
        <Text style={[styles.heroSub, { color: palette.textMuted }]}>
          {control.heroSubtitle}
        </Text>
      </View>

      {isLoading || announcementsQuery.isPending || blogQuery.isPending ? (
        <SkeletonBlock height={158} />
      ) : (
        <DashboardSnapshot
          title="Club snapshot"
          value={tournaments.length}
          caption="Events in the calendar"
          metrics={[
            { label: 'Events', value: tournaments.length },
            { label: 'Notices', value: announcementsQuery.data?.announcements.length ?? 0 },
            { label: 'Articles', value: blogQuery.data?.articles.length ?? 0 },
          ]}
          onPress={() => router.push('/(public)/tournaments')}
        />
      )}

      <View style={styles.overviewSection}>
        <View style={styles.overviewGrid}>
          <PastelOverviewCard
            value={announcementsQuery.data?.announcements.length ?? 0}
            label="Notices"
            tone="peach"
            onPress={notices.length > 0
              ? () => scrollRef.current?.scrollTo({ y: announcementsOffset.current, animated: true })
              : undefined}
          />
          <PastelOverviewCard
            value={blogQuery.data?.articles.length ?? 0}
            label="Articles"
            tone="sky"
            onPress={featuredArticle?.slug
              ? () => router.push({ pathname: '/article/[slug]', params: { slug: featuredArticle.slug } })
              : undefined}
          />
        </View>
      </View>

      {control.announcementBannerEnabled && control.announcementBannerText ? (
        <GlassCard
          goldBorder={control.announcementBannerTone === 'gold'}
          style={{
            backgroundColor:
              control.announcementBannerTone === 'warning'
                ? palette.warningSoft
                : palette.goldSoft,
          }}
        >
          <Text style={[styles.heroSub, { color: palette.text, fontWeight: '700' }]}>
            {control.announcementBannerText}
          </Text>
        </GlassCard>
      ) : null}

      <GlassCard style={styles.hero}>
        {control.heroBadge ? <StatusPill label={control.heroBadge} tone="gold" /> : null}
        <View style={styles.heroBtns}>
          <View style={styles.btnHalf}>
            <SpringButton
              title="Player Sign In"
              onPress={() => router.push('/auth/sign-in')}
            />
          </View>
          {control.allowNewRegistrations && !control.readOnlyMode ? (
            <View style={styles.btnHalf}>
              <SpringButton
                title="Create ID"
                variant="outline"
                onPress={() => router.push('/auth/sign-up')}
              />
            </View>
          ) : null}
        </View>
      </GlassCard>

      {upcoming ? (
        <GlassCard
          goldBorder
          onPress={() =>
            router.push({ pathname: '/tournament/[id]', params: { id: upcoming.id } })
          }
          style={styles.card}
        >
          <StatusPill label={upcoming.status} />
          <Text style={[styles.cardTitle, { color: palette.text }]}>{upcoming.title}</Text>
          <Text style={[styles.cardSub, { color: palette.textMuted }]}>
            {upcoming.venue} • {upcoming.startDateLabel || formatDateShort(upcoming.startDateIso ?? upcoming.startDate)}
          </Text>
          <Text style={[styles.link, { color: palette.gold }]}>
            Inspect Categories & Rules →
          </Text>
        </GlassCard>
      ) : null}

      <View style={styles.toolsRow}>
        <GlassCard style={styles.toolTile} onPress={() => router.push('/verify')}>
          <Ionicons name="shield-checkmark-outline" size={22} color={palette.gold} />
          <Text style={[styles.toolTitle, { color: palette.text }]}>Verify ID / Cert</Text>
        </GlassCard>
        <GlassCard style={styles.toolTile} onPress={() => router.push('/support/contact')}>
          <Ionicons name="mail-outline" size={22} color={palette.gold} />
          <Text style={[styles.toolTitle, { color: palette.text }]}>Contact CKC</Text>
        </GlassCard>
      </View>

      {notices.length > 0 ? (
        <View
          onLayout={(event) => { announcementsOffset.current = event.nativeEvent.layout.y; }}
          style={styles.noticeSection}
        >
          <Text accessibilityRole="header" style={[styles.secHead, { color: palette.text }]}>
            Announcements
          </Text>
          {notices.map((n) => (
            <GlassCard key={n.id} style={styles.card}>
              <Text style={[styles.noticeTitle, { color: palette.text }]}>{n.title}</Text>
              {n.message || n.summary ? (
                <Text style={[styles.cardSub, { color: palette.textMuted }]}>
                  {n.message || n.summary}
                </Text>
              ) : null}
            </GlassCard>
          ))}
        </View>
      ) : null}

      {articles.length > 0 ? (
        <>
          <Text style={[styles.secHead, { color: palette.text }]}>Club Journal &amp; News</Text>
          {articles.map((art) => (
            <GlassCard
              key={art.id}
              onPress={() =>
                router.push({ pathname: '/article/[slug]', params: { slug: art.slug } })
              }
              style={styles.card}
            >
              {art.coverImageUrl ? (
                <Image
                  source={{ uri: art.coverImageUrl }}
                  style={styles.cover}
                  resizeMode="cover"
                />
              ) : null}
              <Text style={[styles.noticeTitle, { color: palette.text }]}>{art.title}</Text>
              {art.excerpt ? (
                <Text style={[styles.cardSub, { color: palette.textMuted }]} numberOfLines={2}>
                  {art.excerpt}
                </Text>
              ) : null}
            </GlassCard>
          ))}
        </>
      ) : null}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  loginPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  loginText: { fontSize: 12.5, fontWeight: '800' },
  hero: { gap: 12 },
  intro: { gap: 5, paddingVertical: 8 },
  heroTitle: { fontSize: 33, fontWeight: '800', letterSpacing: -1.4 },
  heroSub: { fontSize: 13.5, lineHeight: 20 },
  heroBtns: { flexDirection: 'row', gap: 10 },
  btnHalf: { flex: 1 },
  card: { gap: 8 },
  cardTitle: { fontSize: 17, fontWeight: '800' },
  cardSub: { fontSize: 13, lineHeight: 19 },
  link: { fontSize: 13, fontWeight: '700' },
  toolsRow: { flexDirection: 'row', gap: 10 },
  toolTile: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: 14 },
  toolTitle: { fontSize: 13.5, fontWeight: '700' },
  secHead: { fontSize: 16, fontWeight: '800', marginTop: 4 },
  overviewSection: { gap: 10 },
  overviewGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  noticeSection: { gap: 10 },
  noticeTitle: { fontSize: 15, fontWeight: '700' },
  cover: { width: '100%', height: 132, borderRadius: 12, marginBottom: 4 },
});
