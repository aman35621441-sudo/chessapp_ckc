import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { Image, Linking, StyleSheet, Text, View } from 'react-native';

import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import { usePublicTournaments } from '@/hooks/usePortalData';
import { resolveApiBaseUrl } from '@/services/apiClient';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import { formatDateShort, formatInr, getCountdownParts } from '@/utils/format';

export default function TournamentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { palette } = useTheme();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const { data: tournaments = [], isLoading } = usePublicTournaments();

  const tournament = tournaments.find((t) => t.id === id);

  if (isLoading && !tournament) {
    return (
      <ScreenShell showBack title="Tournament Details">
        <SkeletonBlock height={220} />
      </ScreenShell>
    );
  }

  if (!tournament) {
    return (
      <ScreenShell showBack title="Tournament Not Found">
        <GlassCard>
          <Text style={[styles.desc, { color: palette.textMuted }]}>
            This tournament is unavailable or has been archived.
          </Text>
        </GlassCard>
      </ScreenShell>
    );
  }

  const countdown = getCountdownParts(tournament.startDateIso ?? tournament.startDate);
  const canRegister = ['open', 'upcoming', 'registration_open', 'active'].includes(
    (tournament.status || '').toLowerCase(),
  );

  return (
    <ScreenShell showBack title={tournament.title} subtitle={tournament.venue}>
      {tournament.posterUrl ? (
        <Image
          source={{ uri: tournament.posterUrl }}
          style={styles.poster}
          resizeMode="cover"
        />
      ) : null}

      <GlassCard goldBorder style={styles.card}>
        <View style={styles.topRow}>
          <StatusPill label={tournament.status} />
          <Text style={[styles.countdown, { color: palette.goldBright }]}>
            {countdown.label}
          </Text>
        </View>

        <Text style={[styles.title, { color: palette.text }]}>{tournament.title}</Text>
        {tournament.subtitle || tournament.seasonLabel ? (
          <Text style={[styles.sub, { color: palette.gold }]}>
            {tournament.subtitle || tournament.seasonLabel}
          </Text>
        ) : null}

        <Text style={[styles.meta, { color: palette.textMuted }]}>
          Venue: {tournament.venue}
          {tournament.city ? `, ${tournament.city}` : ''}
          {'\n'}Date: {tournament.startDateLabel || formatDateShort(tournament.startDateIso ?? tournament.startDate)}
          {tournament.timeControl ? ` • Time Control: ${tournament.timeControl}` : ''}
          {tournament.rounds
            ? ` • ${tournament.rounds}`
            : tournament.totalRounds
              ? ` • ${tournament.totalRounds} Rounds`
              : ''}
        </Text>

        {tournament.description ? (
          <Text style={[styles.desc, { color: palette.text }]}>
            {tournament.description}
          </Text>
        ) : null}

        {canRegister ? (
          <SpringButton
            title={user ? 'Register for This Tournament' : 'Sign In to Register'}
            onPress={() => {
              if (!user) {
                router.push('/auth/sign-in');
                return;
              }
              router.push({
                pathname: '/tournament/register/[id]',
                params: { id: tournament.id },
              });
            }}
          />
        ) : null}

        <SpringButton
          title="View Live Pairings & Standings"
          variant="outline"
          onPress={() => router.push('/(player)/live')}
        />
        <SpringButton
          title="Download Prospectus (PDF)"
          variant="outline"
          onPress={() => {
            Linking.openURL(
              `${resolveApiBaseUrl()}/api/tournaments/${encodeURIComponent(tournament.id)}/prospectus`,
            ).catch(() => undefined);
          }}
        />
      </GlassCard>

      <Text style={[styles.secHead, { color: palette.text }]}>
        Categories &amp; Entry Fees ({tournament.categories.length})
      </Text>
      {tournament.categories.map((cat) => {
        const seatLimit = cat.maxSeats ?? cat.maxPlayers;
        const prizeText = cat.categoryPrizePoolInr
          ? `Prize Pool ${formatInr(cat.categoryPrizePoolInr)}`
          : cat.prizePool;
        return (
          <GlassCard key={cat.id} style={styles.catCard}>
            <View style={styles.catRow}>
              <Text style={[styles.catName, { color: palette.text }]}>{cat.name}</Text>
              <Text style={[styles.catFee, { color: palette.goldBright }]}>
                {cat.entryFeeInr > 0 ? formatInr(cat.entryFeeInr) : 'Free'}
              </Text>
            </View>
            {cat.dayLabel || cat.eligibilityNote || prizeText || cat.ageLimit ? (
              <Text style={[styles.meta, { color: palette.textMuted }]}>
                {[cat.dayLabel, prizeText, cat.eligibilityNote ?? cat.ageLimit]
                  .filter(Boolean)
                  .join(' • ')}
              </Text>
            ) : null}
            {seatLimit ? (
              <Text style={[styles.cap, { color: palette.textSubtle }]}>
                Capacity: {cat.registeredCount ?? 0} / {seatLimit} entries
              </Text>
            ) : null}
          </GlassCard>
        );
      })}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  poster: { width: '100%', height: 200, borderRadius: 20 },
  card: { gap: 12 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  countdown: { fontSize: 12.5, fontWeight: '800' },
  title: { fontSize: 21, fontWeight: '800' },
  sub: { fontSize: 14, fontWeight: '600' },
  meta: { fontSize: 13, lineHeight: 20 },
  desc: { fontSize: 14, lineHeight: 21 },
  secHead: { fontSize: 16, fontWeight: '800', marginTop: 4 },
  catCard: { gap: 6 },
  catRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  catName: { fontSize: 15.5, fontWeight: '800', flex: 1 },
  catFee: { fontSize: 15.5, fontWeight: '900' },
  cap: { fontSize: 12 },
});
