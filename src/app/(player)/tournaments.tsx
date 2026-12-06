import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { GlassCard } from '@/components/GlassCard';
import { OfflineBanner } from '@/components/OfflineBanner';
import { ScreenShell } from '@/components/ScreenShell';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { StatusPill } from '@/components/StatusPill';
import { usePlayerPortal, usePublicTournaments } from '@/hooks/usePortalData';
import { useTheme } from '@/theme/ThemeProvider';
import { formatDateShort, formatInr } from '@/utils/format';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'open', label: 'Open' },
  { key: 'live', label: 'Live' },
  { key: 'completed', label: 'Completed' },
] as const;

type StatusFilter = (typeof FILTERS)[number]['key'];

export default function PlayerTournamentsScreen() {
  const { palette } = useTheme();
  const router = useRouter();
  const { data: tournaments = [], isLoading, refetch, isRefetching } = usePublicTournaments();
  const { data: portal } = usePlayerPortal();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('all');

  const registeredMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const reg of portal?.registrations ?? []) {
      map.set(reg.tournamentId, reg.registrationStatus);
    }
    return map;
  }, [portal?.registrations]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tournaments.filter((t) => {
      if (t.isArchived) return false;
      const st = (t.status || '').toLowerCase();
      if (filter === 'open' && !['open', 'upcoming', 'registration_open'].includes(st)) {
        return false;
      }
      if (filter === 'live' && !['live', 'ongoing', 'active'].includes(st)) {
        return false;
      }
      if (filter === 'completed' && st !== 'completed') {
        return false;
      }
      if (!q) return true;
      return (
        String(t.title ?? '').toLowerCase().includes(q) ||
        String(t.venue ?? '').toLowerCase().includes(q) ||
        String(t.city ?? '').toLowerCase().includes(q)
      );
    });
  }, [tournaments, query, filter]);

  return (
    <ScreenShell
      title="Tournaments"
      subtitle="Official CKC Rated & Club Events"
      refreshing={isRefetching}
      onRefresh={() => refetch()}
      bottomPadding={104}
    >
      <OfflineBanner onRetry={() => refetch()} />

      <View
        style={[
          styles.searchBox,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Ionicons name="search-outline" size={18} color={palette.textMuted} />
        <TextInput
          placeholder="Search tournament, venue, city..."
          placeholderTextColor={palette.textSubtle}
          value={query}
          onChangeText={setQuery}
          style={[styles.searchInput, { color: palette.text }]}
        />
      </View>

      <View style={styles.filterRow}>
        {FILTERS.map(({ key, label }) => {
          const active = filter === key;
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setFilter(key)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? palette.text : palette.surface,
                  borderColor: active ? palette.text : palette.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: active ? palette.bg : palette.text },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {isLoading ? (
        <View style={styles.skeletonList}>
          <SkeletonBlock height={150} />
          <SkeletonBlock height={150} />
        </View>
      ) : filtered.length === 0 ? (
        <GlassCard>
          <Text style={[styles.emptyText, { color: palette.textMuted }]}>
            No tournaments match this filter right now.
          </Text>
        </GlassCard>
      ) : (
        filtered.map((item, index) => {
          const regStatus = registeredMap.get(item.id);
          const minFee =
            item.categories.length > 0
              ? Math.min(...item.categories.map((c) => c.entryFeeInr ?? 0))
              : (item.entryFeeInr ?? 0);

          return (
            <View key={item.id} style={styles.timelineRow}>
              <View style={styles.timelineRail} importantForAccessibility="no">
                {index < filtered.length - 1 ? (
                  <View style={[styles.timelineLine, { backgroundColor: palette.borderGold }]} />
                ) : null}
                <View style={[styles.timelineDot, { borderColor: palette.gold, backgroundColor: palette.goldSoft }]} />
              </View>
              <GlassCard
                goldBorder={Boolean(regStatus)}
                onPress={() =>
                  router.push({ pathname: '/tournament/[id]', params: { id: item.id } })
                }
                style={styles.card}
              >
                {item.posterUrl ? (
                  <Image
                    source={{ uri: item.posterUrl }}
                    style={styles.poster}
                    resizeMode="cover"
                  />
                ) : null}

                <View style={styles.badges}>
                  <StatusPill label={item.status} />
                  {regStatus ? (
                    <StatusPill label={`Entry: ${regStatus}`} tone="success" />
                  ) : null}
                </View>

                <Text style={[styles.title, { color: palette.text }]}>{item.title}</Text>
                <Text style={[styles.meta, { color: palette.textMuted }]}>
                  {item.venue} • {item.startDateLabel || formatDateShort(item.startDateIso ?? item.startDate)}
                </Text>

                <View style={styles.bottomRow}>
                  <Text style={[styles.fee, { color: palette.goldBright }]}>
                    {minFee > 0 ? `From ${formatInr(minFee)}` : 'Free Entry'}
                  </Text>
                  <Text style={[styles.catCount, { color: palette.textMuted }]}>
                    {item.categories.length} Categories →
                  </Text>
                </View>
              </GlassCard>
            </View>
          );
        })
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 14.5,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  skeletonList: {
    gap: 12,
  },
  emptyText: {
    textAlign: 'center',
    paddingVertical: 14,
    fontSize: 13.5,
  },
  timelineRow: { flexDirection: 'row', gap: 8 },
  timelineRail: { width: 16, alignItems: 'center', paddingTop: 19 },
  timelineLine: { position: 'absolute', top: 20, bottom: -34, width: 1 },
  timelineDot: { width: 13, height: 13, borderRadius: 7, borderWidth: 2 },
  card: { flex: 1, gap: 8 },
  poster: {
    width: '100%',
    height: 146,
    borderRadius: 18,
    marginBottom: 4,
  },
  badges: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  title: {
    fontSize: 17.5,
    fontWeight: '800',
  },
  meta: {
    fontSize: 13,
  },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  fee: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  catCount: {
    fontSize: 12.5,
    fontWeight: '700',
  },
});
