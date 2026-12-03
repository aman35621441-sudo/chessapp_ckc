import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import React, { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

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
import type { TournamentRegistration } from '@/types/api';
import { parseCheckInScanPayload } from '@/utils/qr';

interface ScanOutcome {
  tone: 'success' | 'warning' | 'danger';
  headline: string;
  details: string;
  registration?: TournamentRegistration;
  scannedAt: string;
}

export default function StaffQrCheckInScannerScreen() {
  const { palette } = useTheme();
  const user = useAuthStore((s) => s.user);
  const caps = getStaffCapabilities(user);
  const { data: tournaments = [] } = usePublicTournaments();
  const [permission, requestPermission] = useCameraPermissions();

  const [selectedTid, setSelectedTid] = useState<string>('');
  const [manualQuery, setManualQuery] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lastOutcome, setLastOutcome] = useState<ScanOutcome | null>(null);
  const [recentHistory, setRecentHistory] = useState<ScanOutcome[]>([]);

  // Prevents accidental double check-ins on the same barcode frame
  const lastScanRef = useRef<{ payload: string; ts: number }>({ payload: '', ts: 0 });

  if (!caps.canScanCheckIn) {
    return (
      <ScreenShell title="QR Scanner Desk" bottomPadding={104}>
        <GlassCard goldBorder>
          <StatusPill label="Permission Restricted" tone="danger" />
          <Text style={[styles.desc, { color: palette.textMuted }]}>
            Gate check-in requires registrations, players, or tournaments staff permission.
          </Text>
        </GlassCard>
      </ScreenShell>
    );
  }

  const executeCheckIn = async (rawInput: string) => {
    const parsed = parseCheckInScanPayload(rawInput);
    if (!parsed.query) return;

    setBusy(true);
    try {
      const targetTournamentId = selectedTid || parsed.tournamentId;
      const res = await ckcApi.checkInRegistration(parsed.query, targetTournamentId);
      const reg = res.registration;

      let outcome: ScanOutcome;
      if (res.alreadyCheckedIn) {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(
          () => undefined,
        );
        outcome = {
          tone: 'warning',
          headline: `Already Checked In — ${reg.playerName}`,
          details: `${reg.categoryName || reg.categoryId} • ${reg.ckcPlayerId || reg.id} • Pay: ${reg.paymentStatus.toUpperCase()}`,
          registration: reg,
          scannedAt: new Date().toLocaleTimeString(),
        };
      } else {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
          () => undefined,
        );
        outcome = {
          tone: 'success',
          headline: `Check-In Confirmed — ${reg.playerName}`,
          details: `${reg.categoryName || reg.categoryId} • Pay: ${reg.paymentStatus.toUpperCase()} • Desk: ${reg.attendanceStatus ?? 'present'}`,
          registration: reg,
          scannedAt: new Date().toLocaleTimeString(),
        };
      }
      setLastOutcome(outcome);
      setRecentHistory((prev) => [outcome, ...prev.slice(0, 11)]);
    } catch (err) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
        () => undefined,
      );
      const msg =
        err instanceof ApiError ? err.message : 'Check-in lookup failed.';
      const outcome: ScanOutcome = {
        tone: 'danger',
        headline: 'Entry Pass Rejected / Not Found',
        details: `${msg} (Query: ${parsed.query})`,
        scannedAt: new Date().toLocaleTimeString(),
      };
      setLastOutcome(outcome);
      setRecentHistory((prev) => [outcome, ...prev.slice(0, 11)]);
    } finally {
      setBusy(false);
    }
  };

  const toggleCamera = async () => {
    if (!cameraActive) {
      if (!permission?.granted) {
        const next = await requestPermission();
        if (!next.granted) {
          setLastOutcome({
            tone: 'danger',
            headline: 'Camera Permission Needed',
            details: 'Enable camera permission or use Manual ID check-in below.',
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
      title="QR Check-In Desk"
      subtitle="Atomic Gate Verification & Attendance"
      bottomPadding={104}
    >
      {/* Optional Tournament Scope Selector */}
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
                executeCheckIn(data);
              }}
            />
          </View>
        ) : (
          <Text style={[styles.desc, { color: palette.textMuted }]}>
            Activate the venue QR scanner to verify player entry passes continuously at gate check-in.
          </Text>
        )}

        <SpringButton
          title={cameraActive ? 'Pause Camera Scanner' : 'Start Camera QR Scanner'}
          variant={cameraActive ? 'outline' : 'primary'}
          onPress={toggleCamera}
        />
      </GlassCard>

      {/* Manual Fallback */}
      <GlassCard style={styles.card}>
        <FormField
          label="Manual CKC Player ID or Registration ID"
          autoCapitalize="characters"
          placeholder="CKC-2026-00101 or reg_..."
          value={manualQuery}
          onChangeText={setManualQuery}
        />
        <SpringButton
          title="Check In Player"
          loading={busy}
          onPress={() => executeCheckIn(manualQuery)}
        />
      </GlassCard>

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
  hList: { flexDirection: 'row', gap: 8, paddingRight: 16 },
  pillBtn: { minWidth: 120 },
  card: { gap: 12 },
  cameraClip: { height: 260, borderRadius: 16, overflow: 'hidden' },
  camera: { flex: 1 },
  desc: { fontSize: 13, lineHeight: 19 },
  outHead: { fontSize: 17, fontWeight: '800', marginTop: 8 },
  secHead: { fontSize: 16, fontWeight: '800', marginTop: 4 },
  logCard: { gap: 4 },
  logTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  time: { fontSize: 11.5 },
  logTitle: { fontSize: 14.5, fontWeight: '800' },
});
