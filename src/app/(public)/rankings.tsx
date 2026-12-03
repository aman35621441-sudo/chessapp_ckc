import { useQuery } from '@tanstack/react-query';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { ckcApi } from '@/services/apiClient';
import { useTheme } from '@/theme/ThemeProvider';

export default function PublicRankingsScreen() {
  const { palette } = useTheme();
  const query = useQuery({
    queryKey: ['public-rankings'],
    queryFn: () => ckcApi.getRankings(1, 50),
  });

  return (
    <ScreenShell
      title="Club Rankings"
      subtitle="Official CKC Player Leaderboard"
      refreshing={query.isRefetching}
      onRefresh={() => query.refetch()}
      bottomPadding={104}
    >
      {query.isLoading ? (
        <SkeletonBlock height={220} />
      ) : (
        <GlassCard goldBorder style={styles.card}>
          {(query.data?.rankings ?? []).length === 0 ? (
            <Text style={[styles.empty, { color: palette.textMuted }]}>
              No ranked players published yet.
            </Text>
          ) : (
            (query.data?.rankings ?? []).map((row) => (
              <View
                key={`${row.rank}-${row.ckcPlayerId}`}
                style={[styles.row, { borderColor: palette.border }]}
              >
                <Text style={[styles.rank, { color: palette.goldBright }]}>
                  #{row.rank}
                </Text>
                <View style={styles.info}>
                  <Text style={[styles.name, { color: palette.text }]}>
                    {row.fullName}
                  </Text>
                  <Text style={[styles.sub, { color: palette.textMuted }]}>
                    {row.ckcPlayerId}
                    {row.district ? ` • ${row.district}` : ''}
                    {row.state ? `, ${row.state}` : ''}
                  </Text>
                </View>
                <Text style={[styles.rating, { color: palette.gold }]}>
                  {row.fideRating ?? 'Unrated'}
                </Text>
              </View>
            ))
          )}
        </GlassCard>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  card: { gap: 4 },
  empty: { textAlign: 'center', paddingVertical: 14, fontSize: 13 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  rank: { width: 38, fontSize: 14, fontWeight: '800' },
  info: { flex: 1 },
  name: { fontSize: 14.5, fontWeight: '700' },
  sub: { fontSize: 12 },
  rating: { fontSize: 13.5, fontWeight: '800' },
});
