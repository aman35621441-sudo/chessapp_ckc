import { useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FormField } from '@/components/FormField';
import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import { usePlayerPortal } from '@/hooks/usePortalData';
import { ApiError, ckcApi } from '@/services/apiClient';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import { formatInr } from '@/utils/format';

export default function PlayerAcademyScreen() {
  const { palette } = useTheme();
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const { data: portal, refetch, isRefetching } = usePlayerPortal();

  const dailyPuzzleQuery = useQuery({
    queryKey: ['lichess-daily-puzzle'],
    queryFn: () => ckcApi.getDailyLichessPuzzle(),
  });

  const [lichessHandle, setLichessHandle] = useState(user?.lichessUsername ?? '');
  const [puzzleMoves, setPuzzleMoves] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const courses = portal?.academyCatalogue ?? [];
  const puzzles = portal?.academyPuzzles ?? [];
  const solvedIds = new Set(portal?.academySolvedPuzzleIds ?? []);

  const handleLinkLichess = async () => {
    if (!lichessHandle.trim()) return;
    setFeedback(null);
    setBusyId('lichess');
    try {
      await ckcApi.linkLichessUsername(lichessHandle.trim());
      setFeedback(`Linked Lichess handle "${lichessHandle.trim()}" successfully.`);
      queryClient.invalidateQueries({ queryKey: ['player-portal'] });
    } catch (err) {
      setFeedback(err instanceof ApiError ? err.message : 'Unable to link handle.');
    } finally {
      setBusyId(null);
    }
  };

  const handleEnroll = async (courseId: string) => {
    if (!user) return;
    setFeedback(null);
    setBusyId(courseId);
    try {
      await ckcApi.enrollAcademyCourse({
        courseId,
        studentName: user.fullName,
        email: user.email,
        phone: user.phone ?? undefined,
      });
      setFeedback('Academy enrollment submitted! Check your enrollments/portal status.');
      refetch();
    } catch (err) {
      setFeedback(err instanceof ApiError ? err.message : 'Enrollment request failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSolvePuzzle = async (puzzleId: string) => {
    const moveUci = (puzzleMoves[puzzleId] ?? '').trim();
    if (!moveUci) return;
    setFeedback(null);
    setBusyId(puzzleId);
    try {
      const res = await ckcApi.attemptAcademyPuzzle(puzzleId, moveUci);
      setFeedback(
        res.solved
          ? `Brilliant move! Puzzle solved cleanly. Total Tactics XP: ${res.score ?? (portal?.academyPuzzleScore ?? 0) + 1}`
          : 'Not the best continuation — try another tactical move.',
      );
      refetch();
    } catch (err) {
      setFeedback(err instanceof ApiError ? err.message : 'Unable to verify move.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ScreenShell
      showBack
      title="CKC Academy & Tactics"
      subtitle={`Tactics Score: ${portal?.academyPuzzleScore ?? 0} XP`}
      refreshing={isRefetching}
      onRefresh={() => {
        refetch();
        dailyPuzzleQuery.refetch();
      }}
    >
      {feedback ? (
        <GlassCard goldBorder>
          <Text style={[styles.feedback, { color: palette.goldBright }]}>{feedback}</Text>
        </GlassCard>
      ) : null}

      {/* Lichess Integration */}
      <GlassCard goldBorder style={styles.card}>
        <StatusPill label="Lichess Sync" tone="gold" />
        <Text style={[styles.secTitle, { color: palette.text }]}>
          Daily Chess Tactics &amp; Lichess Handle
        </Text>
        {dailyPuzzleQuery.data ? (
          <Text style={[styles.meta, { color: palette.textMuted }]}>
            Daily Lichess Puzzle ID:{' '}
            {String(
              (dailyPuzzleQuery.data.puzzle as Record<string, unknown> | undefined)?.id ??
                'Ready',
            )}{' '}
            • Rating:{' '}
            {String(
              (dailyPuzzleQuery.data.puzzle as Record<string, unknown> | undefined)
                ?.rating ?? 'Club',
            )}
          </Text>
        ) : null}
        <FormField
          label="Your Lichess Username"
          autoCapitalize="none"
          value={lichessHandle}
          onChangeText={setLichessHandle}
          placeholder="e.g. DrNykterstein"
        />
        <SpringButton
          title="Save Lichess Handle"
          variant="outline"
          loading={busyId === 'lichess'}
          onPress={handleLinkLichess}
        />
      </GlassCard>

      {/* Academy Courses */}
      <Text style={[styles.heading, { color: palette.text }]}>
        Training Cohorts &amp; Courses ({courses.length})
      </Text>
      {courses.length === 0 ? (
        <GlassCard>
          <Text style={[styles.meta, { color: palette.textMuted }]}>
            Academy training batches will appear here when published by coaches.
          </Text>
        </GlassCard>
      ) : (
        courses.map((course) => (
          <GlassCard key={course.id} style={styles.card}>
            <View style={styles.topRow}>
              <StatusPill label={course.level || 'All Levels'} />
              <Text style={[styles.fee, { color: palette.goldBright }]}>
                {course.feeInr ? formatInr(course.feeInr) : 'Contact Club'}
              </Text>
            </View>
            <Text style={[styles.secTitle, { color: palette.text }]}>{course.title}</Text>
            {course.description ? (
              <Text style={[styles.meta, { color: palette.textMuted }]}>
                {course.description}
              </Text>
            ) : null}
            <SpringButton
              title="Enroll in Cohort"
              variant="burgundy"
              loading={busyId === course.id}
              onPress={() => handleEnroll(course.id)}
            />
          </GlassCard>
        ))
      )}

      {/* Club Puzzles */}
      <Text style={[styles.heading, { color: palette.text }]}>
        Academy Puzzles ({puzzles.length})
      </Text>
      {puzzles.slice(0, 6).map((puz) => {
        const isSolved = solvedIds.has(puz.id);
        return (
          <GlassCard key={puz.id} goldBorder={isSolved} style={styles.card}>
            <View style={styles.topRow}>
              <StatusPill label={isSolved ? 'Solved' : puz.difficulty || 'Tactic'} />
              <Text style={[styles.fee, { color: palette.gold }]}>
                +{puz.points ?? 10} XP
              </Text>
            </View>
            <Text style={[styles.secTitle, { color: palette.text }]}>
              {puz.title || 'Chess Tactical Exercise'}
            </Text>
            {puz.fen ? (
              <Text style={[styles.fen, { color: palette.textSubtle }]}>
                FEN: {puz.fen}
              </Text>
            ) : null}
            <FormField
              label="Enter Best Move (UCI e.g. e2e4 or SAN)"
              autoCapitalize="none"
              value={puzzleMoves[puz.id] ?? ''}
              onChangeText={(txt) =>
                setPuzzleMoves((prev) => ({ ...prev, [puz.id]: txt }))
              }
            />
            <SpringButton
              title={isSolved ? 'Replay Move' : 'Submit Move'}
              variant="outline"
              loading={busyId === puz.id}
              onPress={() => handleSolvePuzzle(puz.id)}
            />
          </GlassCard>
        );
      })}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  feedback: { fontSize: 13.5, fontWeight: '700' },
  card: { gap: 10 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  secTitle: { fontSize: 16.5, fontWeight: '800' },
  meta: { fontSize: 13, lineHeight: 19 },
  heading: { fontSize: 16, fontWeight: '800', marginTop: 4 },
  fee: { fontSize: 14.5, fontWeight: '800' },
  fen: { fontSize: 11.5 },
});
