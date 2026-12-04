import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import React, { useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FormField } from '@/components/FormField';
import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import { usePublicTournaments } from '@/hooks/usePortalData';
import { getStaffCapabilities } from '@/permissions/rbac';
import { ApiError, ckcApi } from '@/services/apiClient';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import type { PairingResultCode, TournamentRegistration } from '@/types/api';
import { parseCheckInScanPayload } from '@/utils/qr';

interface ScanOutcome {
  tone: 'success' | 'warning' | 'danger';
  headline: string;
  details: string;
  registration?: TournamentRegistration;
  scannedAt: string;
}

type TableQrContext = Awaited<ReturnType<typeof ckcApi.resolveTableQr>>;

export default function StaffQrCheckInScannerScreen() {
  const { palette } = useTheme();
  const user = useAuthStore((s) => s.user);
  const caps = getStaffCapabilities(user);
  const { data: tournaments = [] } = usePublicTournaments();
  const [permission, requestPermission] = useCameraPermissions();

  const [scanMode, setScanMode] = useState<'auto' | 'gate' | 'table'>('auto');
  const [selectedTid, setSelectedTid] = useState<string>('');
  const [manualQuery, setManualQuery] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [busy, setBusy] = useState(false);

  const [lastOutcome, setLastOutcome] = useState<ScanOutcome | null>(null);
  const [tableSession, setTableSession] = useState<TableQrContext | null>(null);
  const [playerCrossCheckInput, setPlayerCrossCheckInput] = useState('');
  const [issueReasonInput, setIssueReasonInput] = useState('');
  const [recentHistory, setRecentHistory] = useState<ScanOutcome[]>([]);

  const lastScanRef = useRef<{ payload: string; ts: number }>({ payload: '', ts: 0 });

  if (!caps.canScanCheckIn) {
    return (
      <ScreenShell title="QR Desk & Table Verification" bottomPadding={104}>
        <GlassCard goldBorder>
          <StatusPill label="Permission Restricted" tone="danger" />
          <Text style={[styles.desc, { color: palette.textMuted }]}>
            QR scanning requires registrations, players, or tournaments staff permission.
          </Text>
        </GlassCard>
      </ScreenShell>
    );
  }

  const executeScan = async (rawInput: string) => {
    const trimmed = rawInput.trim();
    if (!trimmed) return;
    const parsed = parseCheckInScanPayload(trimmed);

    setBusy(true);
    try {
      const targetTournamentId = selectedTid || parsed.tournamentId;
      const shouldResolveAsTable =
        scanMode === 'table' ||
        parsed.kind === 'table' ||
        /^table\s*\d+$/i.test(trimmed);

      if (shouldResolveAsTable) {
        const res = await ckcApi.resolveTableQr(trimmed, targetTournamentId);
        setTableSession(res);
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
          () => undefined,
        );
        const headline =
          res.scanKind === 'table_qr'
            ? `${res.table?.tableCode ?? 'Table QR'} Resolved`
            : `Player Seated Assignment Found`;
        const details =
          res.scanKind === 'table_qr'
            ? res.pairing
              ? `Round ${Number(res.pairing.round_number ?? 1)} Board #${Number(res.pairing.board_number ?? 1)}: ${String(res.pairing.white_player_name ?? '')} vs ${String(res.pairing.black_player_name ?? 'BYE')}`
              : `${res.table?.displayLabel ?? 'Physical table'} currently has no active round board assigned.`
            : res.seatingCard
              ? `${res.seatingCard.tableCode || `Board ${res.seatingCard.boardNumber}`} • ${res.seatingCard.color} vs ${res.seatingCard.opponentName}`
              : 'Player checked in, no active round table assigned yet.';

        const outcome: ScanOutcome = {
          tone: 'success',
          headline,
          details,
          scannedAt: new Date().toLocaleTimeString(),
        };
        setLastOutcome(outcome);
        setRecentHistory((prev) => [outcome, ...prev.slice(0, 11)]);
        return;
      }

      if (!parsed.query) return;
      const res = await ckcApi.checkInRegistration(parsed.query, targetTournamentId);
      const reg = res.registration;

      const outcome: ScanOutcome = res.alreadyCheckedIn
        ? {
            tone: 'warning',
            headline: `Already Checked In — ${reg.playerName}`,
            details: `${reg.categoryName || reg.categoryId} • ${reg.ckcPlayerId || reg.id} • Pay: ${reg.paymentStatus.toUpperCase()}`,
            registration: reg,
            scannedAt: new Date().toLocaleTimeString(),
          }
        : {
            tone: 'success',
            headline: `Gate Check-In Confirmed — ${reg.playerName}`,
            details: `${reg.categoryName || reg.categoryId} • Pay: ${reg.paymentStatus.toUpperCase()} • Desk: ${reg.attendanceStatus ?? 'present'}`,
            registration: reg,
            scannedAt: new Date().toLocaleTimeString(),
          };
      await Haptics.notificationAsync(
        res.alreadyCheckedIn
          ? Haptics.NotificationFeedbackType.Warning
          : Haptics.NotificationFeedbackType.Success,
      ).catch(() => undefined);
      setLastOutcome(outcome);
      setRecentHistory((prev) => [outcome, ...prev.slice(0, 11)]);
    } catch (err) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
        () => undefined,
      );
      const msg = err instanceof ApiError ? err.message : 'Scan lookup failed.';
      const outcome: ScanOutcome = {
        tone: 'danger',
        headline: 'Verification Rejected / Mismatch',
        details: `${msg} (Input: ${trimmed})`,
        scannedAt: new Date().toLocaleTimeString(),
      };
      setLastOutcome(outcome);
      setRecentHistory((prev) => [outcome, ...prev.slice(0, 11)]);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifySide = async (
    side: 'white' | 'black' | 'both' | 'issue',
    playerCode?: string,
  ) => {
    const tblId = tableSession?.table?.id;
    const pId = tableSession?.pairing?.id ? String(tableSession.pairing.id) : '';
    const rId = tableSession?.assignment?.roundId ?? (tableSession?.pairing?.round_id ? String(tableSession.pairing.round_id) : '');
    if (!tblId || !pId || !rId) return;

    setBusy(true);
    try {
      const res = await ckcApi.verifyTableSeating({
        tableId: tblId,
        pairingId: pId,
        roundId: rId,
        side,
        scannedPlayerCode: playerCode?.trim() || undefined,
        issueReason: side === 'issue' ? issueReasonInput.trim() || 'Player absent / seating issue' : undefined,
      });
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => undefined,
      );
      setTableSession((prev) =>
        prev
          ? {
              ...prev,
              assignment: prev.assignment
                ? {
                    ...prev.assignment,
                    whitePresent: res.whitePresent,
                    blackPresent: res.blackPresent,
                    matchStatus: res.matchStatus,
                  }
                : null,
            }
          : prev,
      );
      setLastOutcome({
        tone: side === 'issue' ? 'warning' : 'success',
        headline:
          side === 'issue'
            ? `Issue Flagged — ${tableSession.table?.tableCode}`
            : `Seating Verified (${side.toUpperCase()})`,
        details: `White: ${res.whitePresent ? 'Present' : 'Wait'} • Black: ${res.blackPresent ? 'Present' : 'Wait'} • Status: ${res.matchStatus.replace(/_/g, ' ')}`,
        scannedAt: new Date().toLocaleTimeString(),
      });
      setPlayerCrossCheckInput('');
      setIssueReasonInput('');
    } catch (err) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
        () => undefined,
      );
      Alert.alert(
        'Seating Verification Alert',
        err instanceof ApiError ? err.message : 'Unable to verify seating.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitTableResult = (resultCode: PairingResultCode) => {
    const tblId = tableSession?.table?.id;
    const pId = tableSession?.pairing?.id ? String(tableSession.pairing.id) : '';
    const rId = tableSession?.assignment?.roundId ?? (tableSession?.pairing?.round_id ? String(tableSession.pairing.round_id) : '');
    if (!tblId || !pId || !rId) return;

    Alert.alert(
      'Submit Official Match Result',
      `Confirm result "${resultCode}" bound to ${tableSession?.table?.tableCode} (Board #${Number(tableSession?.pairing?.board_number ?? 1)})?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Submit Result',
          onPress: async () => {
            setBusy(true);
            try {
              const res = await ckcApi.submitTableResult({
                tableId: tblId,
                pairingId: pId,
                roundId: rId,
                result: resultCode,
                reason: 'Table QR score submission',
              });
              setTableSession((prev) =>
                prev
                  ? {
                      ...prev,
                      pairing: res.pairing,
                      assignment: prev.assignment
                        ? { ...prev.assignment, matchStatus: 'result_recorded' }
                        : null,
                    }
                  : prev,
              );
              setLastOutcome({
                tone: 'success',
                headline: `Result Recorded: ${resultCode}`,
                details: `${tableSession?.table?.tableCode} • Round ${Number(tableSession?.pairing?.round_number ?? 1)}`,
                scannedAt: new Date().toLocaleTimeString(),
              });
            } catch (err) {
              Alert.alert(
                'Score Submission Blocked',
                err instanceof ApiError ? err.message : 'Could not submit result.',
              );
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  };

  const toggleCamera = async () => {
    if (!cameraActive) {
      if (!permission?.granted) {
        const next = await requestPermission();
        if (!next.granted) {
          setLastOutcome({
            tone: 'danger',
            headline: 'Camera Permission Needed',
            details: 'Enable camera permission or type a Table / Player code below.',
            scannedAt: new Date().toLocaleTimeString(),
          });
          return;
        }
      }
      setCameraActive(true);
    } else {
      setCameraActive(false);
    }
  };

  return (
    <ScreenShell
      title="Table QR & Gate Scanner"
      subtitle="Entry Check-In, White/Black Seating & Match Results"
      bottomPadding={104}
    >
      <View style={styles.modeRow}>
        {(
          [
            ['auto', 'Auto Detect'],
            ['table', 'Table QR Mode'],
            ['gate', 'Gate Entry Pass'],
          ] as const
        ).map(([id, label]) => {
          const active = scanMode === id;
          return (
            <Pressable
              key={id}
              onPress={() => setScanMode(id)}
              style={[
                styles.modeChip,
                {
                  backgroundColor: active ? palette.goldSoft : palette.surface,
                  borderColor: active ? palette.borderGold : palette.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.modeChipText,
                  { color: active ? palette.goldBright : palette.textMuted },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {tournaments.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.hList}>
            <SpringButton
              title="All Active Events"
              variant={selectedTid === '' ? 'primary' : 'outline'}
              onPress={() => setSelectedTid('')}
              style={styles.pillBtn}
            />
            {tournaments.slice(0, 5).map((t) => (
              <SpringButton
                key={t.id}
                title={t.title}
                variant={selectedTid === t.id ? 'primary' : 'outline'}
                onPress={() => setSelectedTid(t.id)}
                style={styles.pillBtn}
              />
            ))}
          </View>
        </ScrollView>
      ) : null}

      <GlassCard goldBorder style={styles.card}>
        {cameraActive ? (
          <View style={styles.cameraClip}>
            <CameraView
              style={styles.camera}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => {
                const now = Date.now();
                if (
                  busy ||
                  (lastScanRef.current.payload === data &&
                    now - lastScanRef.current.ts < 2500)
                ) {
                  return;
                }
                lastScanRef.current = { payload: data, ts: now };
                executeScan(data);
              }}
            />
          </View>
        ) : (
          <Text style={[styles.desc, { color: palette.textMuted }]}>
            Scan a permanent Table QR card (ckc:table:...) to verify White/Black seating &amp; submit results, OR scan a player Entry Pass for gate check-in.
          </Text>
        )}

        <SpringButton
          title={cameraActive ? 'Pause Camera Scanner' : 'Start Camera QR Scanner'}
          variant={cameraActive ? 'outline' : 'primary'}
          onPress={toggleCamera}
        />
      </GlassCard>

      <GlassCard style={styles.card}>
        <FormField
          label="Manual Table # / QR Token / CKC ID / Reg ID"
          placeholder="Table 001, ckc:table:..., CKC-2026-00101 or reg_..."
          value={manualQuery}
          onChangeText={setManualQuery}
        />
        <SpringButton
          title="Resolve Code / Check In"
          loading={busy}
          onPress={() => executeScan(manualQuery)}
        />
      </GlassCard>

      {/* Active Scanned Physical Table Control Card */}
      {tableSession?.table && tableSession.pairing ? (
        <GlassCard goldBorder style={styles.card}>
          <View style={styles.logTop}>
            <StatusPill
              label={`${tableSession.table.tableCode} • Round ${Number(tableSession.pairing.round_number ?? 1)}`}
              tone="gold"
            />
            <StatusPill
              label={String(tableSession.pairing.result ?? 'pending').toUpperCase()}
              tone={tableSession.pairing.result === 'pending' ? 'warning' : 'success'}
            />
          </View>
          <Text style={[styles.outHead, { color: palette.text }]}>
            Board #{Number(tableSession.pairing.board_number ?? 1)} ({tableSession.table.hallZone})
          </Text>
          <Text style={[styles.desc, { color: palette.text }]}>
            WHITE: {String(tableSession.pairing.white_player_name ?? '')}{' '}
            {tableSession.pairing.white_ckc_id ? `(${String(tableSession.pairing.white_ckc_id)})` : ''}{' '}
            {tableSession.assignment?.whitePresent ? '✓ PRESENT' : '• Waiting'}
            {'\n'}BLACK: {String(tableSession.pairing.black_player_name ?? 'BYE')}{' '}
            {tableSession.pairing.black_ckc_id ? `(${String(tableSession.pairing.black_ckc_id)})` : ''}{' '}
            {tableSession.assignment?.blackPresent ? '✓ PRESENT' : '• Waiting'}
          </Text>

          <View style={styles.actionRow}>
            <SpringButton
              title="White Seated"
              variant="outline"
              onPress={() => handleVerifySide('white', playerCrossCheckInput)}
              style={styles.halfBtn}
            />
            <SpringButton
              title="Black Seated"
              variant="outline"
              onPress={() => handleVerifySide('black', playerCrossCheckInput)}
              style={styles.halfBtn}
            />
          </View>
          <SpringButton
            title="Verify Both Present (Ready to Play)"
            onPress={() => handleVerifySide('both')}
          />

          <FormField
            label="Optional: Cross-Check Scanned Player ID"
            placeholder="CKC-2026-... or reg_..."
            value={playerCrossCheckInput}
            onChangeText={setPlayerCrossCheckInput}
          />

          <FormField
            label="Report Absence / Wrong Table / Issue"
            placeholder="e.g. Black absent 10 mins / Player at wrong table"
            value={issueReasonInput}
            onChangeText={setIssueReasonInput}
          />
          <SpringButton
            title="Flag Seating Issue / Absence"
            variant="ghost"
            onPress={() => handleVerifySide('issue')}
          />

          {caps.canManageRounds ? (
            <View style={styles.resultSection}>
              <Text style={[styles.secHead, { color: palette.goldBright }]}>
                Record Official Match Result (Table-Bound)
              </Text>
              <View style={styles.resultGrid}>
                {(['1-0', '0.5-0.5', '0-1', '1-0F', '0-1F'] as PairingResultCode[]).map(
                  (code) => (
                    <Pressable
                      key={code}
                      onPress={() => handleSubmitTableResult(code)}
                      style={[
                        styles.scoreBtn,
                        {
                          backgroundColor:
                            tableSession.pairing?.result === code
                              ? palette.goldSoft
                              : palette.surface,
                          borderColor:
                            tableSession.pairing?.result === code
                              ? palette.borderGold
                              : palette.border,
                        },
                      ]}
                    >
                      <Text style={[styles.scoreBtnText, { color: palette.text }]}>{code}</Text>
                    </Pressable>
                  ),
                )}
              </View>
            </View>
          ) : null}
        </GlassCard>
      ) : null}

      {lastOutcome ? (
        <GlassCard
          goldBorder={lastOutcome.tone === 'success'}
          style={{
            borderColor:
              lastOutcome.tone === 'success'
                ? palette.success
                : lastOutcome.tone === 'warning'
                  ? palette.warning
                  : palette.danger,
          }}
        >
          <StatusPill label={lastOutcome.tone} tone={lastOutcome.tone} />
          <Text style={[styles.outHead, { color: palette.text }]}>
            {lastOutcome.headline}
          </Text>
          <Text style={[styles.desc, { color: palette.textMuted }]}>
            {lastOutcome.details}
          </Text>
        </GlassCard>
      ) : null}

      {recentHistory.length > 0 ? (
        <>
          <Text style={[styles.secHead, { color: palette.text }]}>
            Desk Session Log ({recentHistory.length})
          </Text>
          {recentHistory.map((item, idx) => (
            <GlassCard key={`${item.scannedAt}-${idx}`} style={styles.logCard}>
              <View style={styles.logTop}>
                <StatusPill label={item.tone} tone={item.tone} />
                <Text style={[styles.time, { color: palette.textSubtle }]}>
                  {item.scannedAt}
                </Text>
              </View>
              <Text style={[styles.logTitle, { color: palette.text }]}>
                {item.headline}
              </Text>
              <Text style={[styles.desc, { color: palette.textMuted }]}>
                {item.details}
              </Text>
            </GlassCard>
          ))}
        </>
      ) : null}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  modeRow: { flexDirection: 'row', gap: 8 },
  modeChip: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
  },
  modeChipText: { fontSize: 11.5, fontWeight: '800' },
  hList: { flexDirection: 'row', gap: 8, paddingRight: 16 },
  pillBtn: { minWidth: 120 },
  card: { gap: 12 },
  cameraClip: { height: 240, borderRadius: 16, overflow: 'hidden' },
  camera: { flex: 1 },
  desc: { fontSize: 13, lineHeight: 19 },
  outHead: { fontSize: 16.5, fontWeight: '800', marginTop: 4 },
  secHead: { fontSize: 15, fontWeight: '800', marginTop: 4 },
  actionRow: { flexDirection: 'row', gap: 10 },
  halfBtn: { flex: 1 },
  resultSection: { gap: 8, paddingTop: 6 },
  resultGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  scoreBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  scoreBtnText: { fontSize: 13, fontWeight: '800' },
  logCard: { gap: 4 },
  logTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  time: { fontSize: 11.5 },
  logTitle: { fontSize: 14.5, fontWeight: '800' },
});
