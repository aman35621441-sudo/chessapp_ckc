import { useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FormField } from '@/components/FormField';
import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import { getStaffCapabilities } from '@/permissions/rbac';
import { ApiError, ckcApi } from '@/services/apiClient';
import { useAppActivityStore } from '@/state/appActivityStore';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import type { PairingFormat, PairingResultCode } from '@/types/api';

const SCORE_OPTIONS: PairingResultCode[] = [
  '1-0',
  '0.5-0.5',
  '0-1',
  '1-0F',
  '0-1F',
  'bye',
];

export default function StaffRoundsManagerScreen() {
  const { palette } = useTheme();
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const caps = getStaffCapabilities(user);

  const tournamentsQuery = useQuery({
    queryKey: ['admin-tournaments'],
    enabled: caps.canManageRounds,
    queryFn: () => ckcApi.getAdminTournaments(),
  });

  const tournaments = useMemo(
    () => tournamentsQuery.data?.tournaments ?? [],
    [tournamentsQuery.data?.tournaments],
  );
  const [selectedTid, setSelectedTid] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [format, setFormat] = useState<PairingFormat>('swiss');
  const [activeRoundId, setActiveRoundId] = useState<string>('');
  const [incidentSummary, setIncidentSummary] = useState('');
  const [incidentBoard, setIncidentBoard] = useState('');
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const currentTournament =
    tournaments.find((t) => t.id === selectedTid) ?? tournaments[0];
  const effectiveTid = currentTournament?.id ?? '';
  const effectiveCategory =
    selectedCategory ||
    currentTournament?.categories[0]?.categoryKey ||
    currentTournament?.categories[0]?.key ||
    currentTournament?.categories[0]?.id ||
    'open';

  const roundsQuery = useQuery({
    queryKey: ['admin-rounds', effectiveTid, effectiveCategory],
    enabled: caps.canManageRounds && Boolean(effectiveTid && effectiveCategory),
    queryFn: () => ckcApi.getAdminTournamentRounds(effectiveTid, effectiveCategory),
  });

  const incidentsQuery = useQuery({
    queryKey: ['admin-incidents', effectiveTid],
    enabled: caps.canManageRounds && Boolean(effectiveTid),
    queryFn: () => ckcApi.getTournamentIncidents(effectiveTid),
  });

  const rounds = useMemo(() => roundsQuery.data?.rounds ?? [], [roundsQuery.data?.rounds]);

  if (!caps.canManageRounds) {
    return (
      <ScreenShell title="Rounds & Arbiter Desk" bottomPadding={104}>
        <GlassCard goldBorder>
          <StatusPill label="Permission Restricted" tone="danger" />
          <Text style={[styles.desc, { color: palette.textMuted }]}>
            Managing pairings, round publication, and results requires the tournaments staff permission.
          </Text>
        </GlassCard>
      </ScreenShell>
    );
  }

  const activeRound = rounds.find((r) => r.id === activeRoundId) ?? rounds[rounds.length - 1];
  const pairings = (roundsQuery.data?.pairings ?? []).filter(
    (p) => !activeRound || p.roundId === activeRound.id,
  );

  const handleGenerateRound = () => {
    if (!effectiveTid) return;
    Alert.alert(
      'Generate Next Round',
      `Create a ${format.toUpperCase()} pairing draft for "${effectiveCategory}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Generate Draft',
          onPress: async () => {
            setBusy(true);
            setBanner(null);
            try {
              const res = await ckcApi.generateAdminRound(effectiveTid, {
                categoryKey: effectiveCategory,
                format,
              });
              setActiveRoundId(res.round.id);
              setBanner(`Round ${res.round.roundNumber} draft generated.`);
              roundsQuery.refetch();
            } catch (err) {
              setBanner(err instanceof ApiError ? err.message : 'Generation failed.');
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  };

  const handleSetResult = async (pairingId: string, result: PairingResultCode) => {
    setBusy(true);
    setBanner(null);
    useAppActivityStore.getState().beginOperation('staff_result_entry');
    try {
      await ckcApi.updateAdminPairingResult(pairingId, { result });
      roundsQuery.refetch();
    } catch (err) {
      setBanner(err instanceof ApiError ? err.message : 'Result update failed.');
    } finally {
      useAppActivityStore.getState().endOperation('staff_result_entry');
      setBusy(false);
    }
  };

  const handlePublishRound = () => {
    if (!activeRound) return;
    const nextState = !activeRound.isPublished;
    Alert.alert(
      nextState ? 'Publish Round Live' : 'Unpublish Round to Draft',
      nextState
        ? 'Players will see these pairings immediately and receive pairing notifications.'
        : 'Hide this round from public live views?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: nextState ? 'Publish Live' : 'Move to Draft',
          onPress: async () => {
            setBusy(true);
            useAppActivityStore.getState().beginOperation('staff_round_publish');
            try {
              await ckcApi.publishAdminRound(activeRound.id, nextState, nextState);
              setBanner(
                nextState
                  ? `Round ${activeRound.roundNumber} published live.`
                  : `Round ${activeRound.roundNumber} reverted to draft.`,
              );
              roundsQuery.refetch();
              queryClient.invalidateQueries({ queryKey: ['tournament-live'] });
            } catch (err) {
              setBanner(err instanceof ApiError ? err.message : 'Publish update failed.');
            } finally {
              useAppActivityStore.getState().endOperation('staff_round_publish');
              setBusy(false);
            }
          },
        },
      ],
    );
  };

  const handleSyncStandings = async () => {
    if (!effectiveTid) return;
    setBusy(true);
    useAppActivityStore.getState().beginOperation('staff_standings_sync');
    try {
      await ckcApi.syncTournamentStandings(effectiveTid, effectiveCategory);
      setBanner('Official standings synced from published round results.');
      roundsQuery.refetch();
    } catch (err) {
      setBanner(err instanceof ApiError ? err.message : 'Sync failed.');
    } finally {
      useAppActivityStore.getState().endOperation('staff_standings_sync');
      setBusy(false);
    }
  };

  const handleLogIncident = async () => {
    if (!effectiveTid || !incidentSummary.trim()) return;
    setBusy(true);
    try {
      await ckcApi.createTournamentIncident(effectiveTid, {
        categoryKey: effectiveCategory,
        roundNumber: activeRound?.roundNumber,
        boardNumber: incidentBoard ? Number(incidentBoard) || undefined : undefined,
        severity: 'medium',
        summary: incidentSummary.trim(),
      });
      setIncidentSummary('');
      setIncidentBoard('');
      setBanner('Arbiter incident recorded cleanly.');
      incidentsQuery.refetch();
    } catch (err) {
      setBanner(err instanceof ApiError ? err.message : 'Could not log incident.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenShell
      title="Rounds & Arbiter Desk"
      subtitle="Generate, Score & Publish Live Pairings"
      refreshing={roundsQuery.isRefetching}
      onRefresh={() => roundsQuery.refetch()}
      bottomPadding={104}
    >
      {banner ? (
        <GlassCard goldBorder>
          <Text style={[styles.banner, { color: palette.goldBright }]}>{banner}</Text>
        </GlassCard>
      ) : null}

      {/* Event Selector */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={styles.hRow}>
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
                  styles.pill,
                  {
                    backgroundColor: active ? palette.goldSoft : palette.surface,
                    borderColor: active ? palette.borderGold : palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.pillText,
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

      {/* Category Chips */}
      {currentTournament ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.hRow}>
            {currentTournament.categories.map((cat) => {
              const catKey = cat.categoryKey ?? cat.key ?? cat.id;
              const active = effectiveCategory === catKey;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => setSelectedCategory(catKey)}
                  style={[
                    styles.pill,
                    {
                      backgroundColor: active ? palette.burgundySoft : palette.surface,
                      borderColor: active ? palette.borderGold : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.pillText,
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

      {/* Generate Controls */}
      <GlassCard goldBorder style={styles.card}>
        <Text style={[styles.secTitle, { color: palette.text }]}>
          Round Generator &amp; Standings
        </Text>
        <View style={styles.hRow}>
          {(['swiss', 'round_robin', 'knockout'] as PairingFormat[]).map((fmt) => {
            const active = format === fmt;
            return (
              <Pressable
                key={fmt}
                onPress={() => setFormat(fmt)}
                style={[
                  styles.fmtChip,
                  {
                    backgroundColor: active ? palette.goldSoft : palette.surface,
                    borderColor: active ? palette.borderGold : palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.pillText,
                    { color: active ? palette.goldBright : palette.textMuted },
                  ]}
                >
                  {fmt.replace('_', ' ').toUpperCase()}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.btnRow}>
          <View style={styles.flex}>
            <SpringButton
              title="Generate Next Round"
              loading={busy}
              onPress={handleGenerateRound}
            />
          </View>
          <View style={styles.flex}>
            <SpringButton
              title="Sync Standings"
              variant="outline"
              loading={busy}
              onPress={handleSyncStandings}
            />
          </View>
        </View>
      </GlassCard>

      {/* Round Picker */}
      {rounds.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.hRow}>
            {rounds.map((r) => {
              const active = r.id === activeRound?.id;
              return (
                <Pressable
                  key={r.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setActiveRoundId(r.id)}
                  style={[
                    styles.pill,
                    {
                      backgroundColor: active ? palette.text : palette.surface,
                      borderColor: active ? palette.text : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.pillText,
                      { color: active ? palette.bg : palette.text },
                    ]}
                  >
                    R{r.roundNumber} ({r.isPublished ? 'LIVE' : 'DRAFT'})
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      ) : null}

      {activeRound ? (
        <SpringButton
          title={
            activeRound.isPublished
              ? `Round ${activeRound.roundNumber} is LIVE (Tap to Unpublish)`
              : `Publish Round ${activeRound.roundNumber} & Notify Players`
          }
          variant={activeRound.isPublished ? 'outline' : 'burgundy'}
          onPress={handlePublishRound}
        />
      ) : null}

      {/* Pairings Board Cards */}
      {pairings.length === 0 ? (
        <GlassCard>
          <Text style={[styles.desc, { color: palette.textMuted }]}>
            No pairings found for this round/category yet. Tap Generate Next Round above.
          </Text>
        </GlassCard>
      ) : (
        pairings.map((p) => (
          <GlassCard key={p.id} style={styles.card}>
            <View style={styles.pairHead}>
              <StatusPill label={`Board ${p.boardNumber}`} tone="gold" />
              <StatusPill label={`Result: ${p.result}`} />
            </View>
            <Text style={[styles.matchName, { color: palette.text }]}>
              W: {p.whitePlayerName}
            </Text>
            <Text style={[styles.matchName, { color: palette.textMuted }]}>
              B: {p.blackPlayerName ?? 'BYE'}
            </Text>
            <View style={styles.scoresRow}>
              {SCORE_OPTIONS.map((code) => {
                const selected = p.result === code;
                return (
                  <Pressable
                    key={code}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => handleSetResult(p.id, code)}
                    style={[
                      styles.scoreBtn,
                      {
                        backgroundColor: selected ? palette.text : palette.surface,
                        borderColor: selected ? palette.text : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.scoreText,
                        { color: selected ? palette.bg : palette.text },
                      ]}
                    >
                      {code}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </GlassCard>
        ))
      )}

      {/* Arbiter Incident Log */}
      <GlassCard goldBorder style={styles.card}>
        <Text style={[styles.secTitle, { color: palette.text }]}>
          Arbiter Incident Report ({incidentsQuery.data?.incidents?.length ?? 0})
        </Text>
        <FormField
          label="Board Number (Optional)"
          keyboardType="number-pad"
          value={incidentBoard}
          onChangeText={setIncidentBoard}
          placeholder="e.g. 4"
        />
        <FormField
          label="Incident Summary / Claim"
          multiline
          value={incidentSummary}
          onChangeText={setIncidentSummary}
          placeholder="Illegal move / clock irregularity / walkover note..."
        />
        <SpringButton
          title="Record Arbiter Incident"
          variant="outline"
          loading={busy}
          onPress={handleLogIncident}
        />
      </GlassCard>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  banner: { fontSize: 13, fontWeight: '700' },
  hRow: { flexDirection: 'row', gap: 8, paddingRight: 16 },
  pill: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    maxWidth: 220,
  },
  pillText: { fontSize: 12, fontWeight: '800' },
  fmtChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  card: { gap: 10 },
  secTitle: { fontSize: 16, fontWeight: '800' },
  btnRow: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  desc: { fontSize: 13, lineHeight: 19 },
  pairHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  matchName: { fontSize: 14.5, fontWeight: '700' },
  scoresRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  scoreBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
  },
  scoreText: { fontSize: 12, fontWeight: '800' },
});
