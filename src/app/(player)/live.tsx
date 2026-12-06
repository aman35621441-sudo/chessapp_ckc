import { useQuery } from '@tanstack/react-query';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { StatusPill } from '@/components/StatusPill';
import { usePublicTournaments } from '@/hooks/usePortalData';
import { ckcApi } from '@/services/apiClient';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';

type LiveTab = 'overview' | 'mymatch' | 'pairings' | 'results' | 'rankings';

export default function LiveCentreScreen() {
  const { palette } = useTheme();
  const user = useAuthStore((s) => s.user);
  const { data: tournaments = [] } = usePublicTournaments();

  const [selectedTid, setSelectedTid] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [activeTab, setActiveTab] = useState<LiveTab>('pairings');

  const currentTournament = useMemo(
    () =>
      tournaments.find((t) => t.id === selectedTid) ??
      tournaments.find((t) => ['live', 'ongoing', 'active'].includes(t.status)) ??
      tournaments[0],
    [tournaments, selectedTid],
  );

  const effectiveTid = currentTournament?.id ?? '';
  const effectiveCategory =
    selectedCategory ||
    currentTournament?.categories[0]?.categoryKey ||
    currentTournament?.categories[0]?.key ||
    currentTournament?.categories[0]?.id ||
    'open';

  const isLiveTournament = ['live', 'ongoing', 'active'].includes(
    (currentTournament?.status ?? '').toLowerCase(),
  );

  const liveQuery = useQuery({
    queryKey: ['tournament-live', effectiveTid, effectiveCategory],
    enabled: Boolean(effectiveTid),
    refetchInterval: isLiveTournament ? 30_000 : false,
    refetchIntervalInBackground: false,
    queryFn: () => ckcApi.getTournamentLive(effectiveTid, effectiveCategory || undefined),
  });

  const resultsQuery = useQuery({
    queryKey: ['tournament-results', effectiveTid],
    enabled: Boolean(effectiveTid) && activeTab === 'results',
    queryFn: () => ckcApi.getTournamentResults(effectiveTid),
  });

  const rankingsQuery = useQuery({
    queryKey: ['club-rankings'],
    enabled: activeTab === 'rankings',
    queryFn: () => ckcApi.getRankings(1, 30),
  });

  // Never show unpublished draft rounds to players
  const publishedRounds = useMemo(
    () => (liveQuery.data?.rounds ?? []).filter((r) => r.isPublished),
    [liveQuery.data?.rounds],
  );

  const publishedRoundIds = useMemo(
    () => new Set(publishedRounds.map((r) => r.id)),
    [publishedRounds],
  );

  const publishedPairings = useMemo(
    () =>
      (liveQuery.data?.pairings ?? []).filter(
        (p) => publishedRoundIds.size === 0 || publishedRoundIds.has(p.roundId),
      ),
    [liveQuery.data?.pairings, publishedRoundIds],
  );

  const myMatch = useMemo(() => {
    if (!user) return undefined;
    const myCkc = (user.ckcPlayerId ?? '').toUpperCase();
    const myName = user.fullName.toLowerCase();
    return publishedPairings.find(
      (p) =>
        (myCkc &&
          (p.whiteCkcId?.toUpperCase() === myCkc ||
            p.blackCkcId?.toUpperCase() === myCkc)) ||
        p.whitePlayerName.toLowerCase() === myName ||
        (p.blackPlayerName ?? '').toLowerCase() === myName,
    );
  }, [publishedPairings, user]);

  return (
    <ScreenShell
      title="Live Centre"
      subtitle="Published Pairings, Boards & Standings"
      refreshing={liveQuery.isRefetching}
      onRefresh={() => liveQuery.refetch()}
      bottomPadding={104}
    >
      {/* Tournament Horizontal Picker */}
      {tournaments.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.hList}>
            {tournaments.map((t) => {
              const active = t.id === effectiveTid;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => {
                    setSelectedTid(t.id);
                    setSelectedCategory(
                      t.categories[0]?.categoryKey ??
                        t.categories[0]?.key ??
                        t.categories[0]?.id ??
                        'open',
                    );
                  }}
                  style={[
                    styles.selectPill,
                    {
                      backgroundColor: active ? palette.goldSoft : palette.surface,
                      borderColor: active ? palette.borderGold : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.selectText,
                      { color: active ? palette.goldBright : palette.text },
                    ]}
                    numberOfLines={1}
                  >
                    {t.title}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      ) : null}

      {/* Category Chips */}
      {currentTournament && currentTournament.categories.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.hList}>
            {currentTournament.categories.map((cat) => {
              const catKey = cat.categoryKey ?? cat.key ?? cat.id;
              const active = effectiveCategory === catKey;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => setSelectedCategory(catKey)}
                  style={[
                    styles.catChip,
                    {
                      backgroundColor: active ? palette.burgundySoft : palette.surface,
                      borderColor: active ? palette.borderGold : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.catText,
                      { color: active ? palette.ivory : palette.textMuted },
                    ]}
                  >
                    {cat.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      ) : null}

      {/* Sub-Navigation */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={[styles.hList, styles.segmentedTabs, { backgroundColor: palette.surface }]}>
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'mymatch', label: 'My Match' },
              { id: 'pairings', label: 'Pairings' },
              { id: 'results', label: 'Results' },
              { id: 'rankings', label: 'Rankings' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <Pressable
                key={tab.id}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setActiveTab(tab.id)}
                style={[
                  styles.subTab,
                  {
                    backgroundColor: active ? palette.text : palette.surface,
                    borderColor: active ? palette.text : palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.subTabText,
                    { color: active ? palette.bg : palette.text },
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {activeTab === 'overview' ? (
        <GlassCard goldBorder style={styles.sectionCard}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            {currentTournament?.title ?? 'Select a Tournament'}
          </Text>
          <Text style={[styles.meta, { color: palette.textMuted }]}>
            Published Rounds: {publishedRounds.length} • Active Standings Rows:{' '}
            {liveQuery.data?.standings?.length ?? 0}
          </Text>
          {(liveQuery.data?.standings ?? []).slice(0, 15).map((row) => (
            <View
              key={`${row.rank}-${row.playerName}`}
              style={[styles.tableRow, { borderColor: palette.border }]}
            >
              <Text style={[styles.rankCol, { color: palette.goldBright }]}>
                #{row.rank}
              </Text>
              <Text style={[styles.nameCol, { color: palette.text }]} numberOfLines={1}>
                {row.playerName}
              </Text>
              <Text style={[styles.ptsCol, { color: palette.gold }]}>
                {row.points} pts
              </Text>
            </View>
          ))}
          {(liveQuery.data?.standings ?? []).length === 0 ? (
            <Text style={[styles.empty, { color: palette.textMuted }]}>
              Standings will appear once Round 1 results are synced.
            </Text>
          ) : null}
        </GlassCard>
      ) : null}

      {activeTab === 'mymatch' ? (
        <GlassCard goldBorder style={styles.sectionCard}>
          {myMatch ? (
            <>
              <StatusPill
                label={`${myMatch.tableCode ? `${myMatch.tableCode} • ` : ''}Board ${myMatch.boardNumber}`}
                tone="gold"
              />
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                {myMatch.whitePlayerName} (White)
              </Text>
              <Text style={[styles.vsText, { color: palette.gold }]}>vs</Text>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                {myMatch.blackPlayerName ?? 'BYE'} (Black)
              </Text>
              <Text style={[styles.meta, { color: palette.textMuted }]}>
                {myMatch.tableZone ? `Hall / Zone: ${myMatch.tableZone} • ` : ''}Status: {myMatch.result.toUpperCase()}
              </Text>
            </>
          ) : (
            <Text style={[styles.empty, { color: palette.textMuted }]}>
              No active published pairing matched your CKC ID in this category yet.
            </Text>
          )}
        </GlassCard>
      ) : null}

      {activeTab === 'pairings' ? (
        liveQuery.isLoading ? (
          <SkeletonBlock height={140} />
        ) : publishedPairings.length === 0 ? (
          <GlassCard>
            <Text style={[styles.empty, { color: palette.textMuted }]}>
              Pairings will be displayed here as soon as the Chief Arbiter publishes the round.
            </Text>
          </GlassCard>
        ) : (
          publishedPairings.map((p) => {
            const highlight =
              myMatch?.id === p.id;
            return (
              <GlassCard key={p.id} goldBorder={highlight} style={styles.pairingCard}>
                <View style={styles.pairingHeader}>
                  <StatusPill
                    label={`${p.tableCode ? `${p.tableCode} • ` : ''}Board ${p.boardNumber}`}
                    tone={highlight ? 'gold' : 'neutral'}
                  />
                  <StatusPill label={p.result} />
                </View>
                <View style={styles.playersRow}>
                  <View style={styles.playerCol}>
                    <Text style={[styles.pieceTag, { color: palette.textMuted }]}>WHITE</Text>
                    <Text style={[styles.playerName, { color: palette.text }]}>
                      {p.whitePlayerName}
                    </Text>
                    {p.whiteCkcId ? (
                      <Text style={[styles.ckcSmall, { color: palette.gold }]}>
                        {p.whiteCkcId}
                      </Text>
                    ) : null}
                  </View>
                  <View style={styles.playerCol}>
                    <Text style={[styles.pieceTag, { color: palette.textMuted }]}>BLACK</Text>
                    <Text style={[styles.playerName, { color: palette.text }]}>
                      {p.blackPlayerName ?? 'BYE'}
                    </Text>
                    {p.blackCkcId ? (
                      <Text style={[styles.ckcSmall, { color: palette.gold }]}>
                        {p.blackCkcId}
                      </Text>
                    ) : null}
                  </View>
                </View>
              </GlassCard>
            );
          })
        )
      ) : null}

      {activeTab === 'results' ? (
        <GlassCard goldBorder style={styles.sectionCard}>
          {(resultsQuery.data?.results ?? []).length === 0 ? (
            <Text style={[styles.empty, { color: palette.textMuted }]}>
              Official tournament results have not been published yet.
            </Text>
          ) : (
            (resultsQuery.data?.results ?? []).map((r) => (
              <View key={r.id} style={[styles.tableRow, { borderColor: palette.border }]}>
                <Text style={[styles.rankCol, { color: palette.goldBright }]}>
                  #{r.rank}
                </Text>
                <View style={styles.nameColWrap}>
                  <Text style={[styles.playerName, { color: palette.text }]}>
                    {r.playerName}
                  </Text>
                  <Text style={[styles.meta, { color: palette.textMuted }]}>
                    {r.positionLabel || r.categoryName || 'Participant'}
                  </Text>
                </View>
                <Text style={[styles.ptsCol, { color: palette.gold }]}>
                  {r.points != null ? `${r.points} pts` : 'Verified'}
                </Text>
              </View>
            ))
          )}
        </GlassCard>
      ) : null}

      {activeTab === 'rankings' ? (
        <GlassCard goldBorder style={styles.sectionCard}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Official CKC Club Rankings
          </Text>
          {(rankingsQuery.data?.rankings ?? []).map((row) => (
            <View
              key={`${row.rank}-${row.ckcPlayerId}`}
              style={[styles.tableRow, { borderColor: palette.border }]}
            >
              <Text style={[styles.rankCol, { color: palette.goldBright }]}>
                #{row.rank}
              </Text>
              <View style={styles.nameColWrap}>
                <Text style={[styles.playerName, { color: palette.text }]}>
                  {row.fullName}
                </Text>
                <Text style={[styles.meta, { color: palette.textMuted }]}>
                  {row.ckcPlayerId} {row.district ? `• ${row.district}` : ''}
                </Text>
              </View>
              <Text style={[styles.ptsCol, { color: palette.gold }]}>
                {row.fideRating ?? 'Unrated'}
              </Text>
            </View>
          ))}
        </GlassCard>
      ) : null}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  segmentedTabs: { padding: 5, borderRadius: 999 },
  hList: {
    flexDirection: 'row',
    gap: 8,
    paddingRight: 16,
  },
  selectPill: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
    maxWidth: 240,
  },
  selectText: {
    fontSize: 13,
    fontWeight: '700',
  },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  catText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  subTab: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  subTabText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  sectionCard: {
    gap: 10,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  vsText: {
    fontSize: 13,
    fontWeight: '800',
  },
  meta: {
    fontSize: 12.5,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  rankCol: {
    width: 36,
    fontSize: 14,
    fontWeight: '800',
  },
  nameCol: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
  },
  nameColWrap: {
    flex: 1,
  },
  ptsCol: {
    fontSize: 13,
    fontWeight: '800',
  },
  pairingCard: {
    gap: 10,
  },
  pairingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  playersRow: {
    flexDirection: 'row',
    gap: 12,
  },
  playerCol: {
    flex: 1,
    gap: 2,
  },
  pieceTag: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  playerName: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  ckcSmall: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  empty: {
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 12,
  },
});
