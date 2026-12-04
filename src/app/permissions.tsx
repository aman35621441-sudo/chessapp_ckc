import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';

import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import {
  getAllPermissionsStatus,
  openAppPermissionSettings,
  requestCkcPermission,
  type CkcPermissionKind,
  type CkcPermissionState,
  type PermissionSummary,
} from '@/services/permissions';
import { useTheme } from '@/theme/ThemeProvider';

interface PermissionCardSpec {
  kind: CkcPermissionKind;
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  purpose: string;
  uses: string[];
  requiredForCore: boolean;
}

const SPECS: PermissionCardSpec[] = [
  {
    kind: 'notifications',
    title: 'Notifications & Alerts',
    icon: 'notifications-outline',
    purpose:
      'Receive official pairings, round start countdowns, table assignments, result alerts, and CKC announcements.',
    uses: [
      'Round-start & pairing alerts',
      'Table seating & board assignments',
      'Payment verification & certificate alerts',
      'Tournament notices & updates',
    ],
    requiredForCore: false,
  },
  {
    kind: 'camera',
    title: 'Camera Access',
    icon: 'camera-outline',
    purpose:
      'Used on-demand only when you scan passes/tables or capture profile & staff photos.',
    uses: [
      'Scanning player entry passes',
      'Scanning tournament table QR codes',
      'Uploading profile photographs',
      'Sending photos in CKC Team Connect & video calls',
    ],
    requiredForCore: false,
  },
  {
    kind: 'microphone',
    title: 'Microphone Access',
    icon: 'mic-outline',
    purpose:
      'Used strictly for authorized CKC staff voice messages and team audio/video calls.',
    uses: [
      'Staff voice notes in CKC Team Connect',
      'Staff audio group calls',
      'Staff video calls',
    ],
    requiredForCore: false,
  },
];

function stateTone(s: CkcPermissionState): 'success' | 'warning' | 'danger' | 'neutral' {
  if (s === 'granted') return 'success';
  if (s === 'blocked') return 'danger';
  if (s === 'denied') return 'warning';
  return 'neutral';
}

function stateLabel(s: CkcPermissionState): string {
  if (s === 'granted') return 'Allowed';
  if (s === 'blocked') return 'Blocked in Settings';
  if (s === 'denied') return 'Not Granted';
  return 'Not Asked Yet';
}

export default function AppPermissionsScreen() {
  const { palette } = useTheme();
  const [summary, setSummary] = useState<PermissionSummary>({
    notifications: 'undetermined',
    camera: 'undetermined',
    microphone: 'undetermined',
  });
  const [busyKind, setBusyKind] = useState<CkcPermissionKind | null>(null);

  useEffect(() => {
    let active = true;
    const syncAsync = () => {
      getAllPermissionsStatus()
        .then((next) => {
          if (active) setSummary(next);
        })
        .catch(() => undefined);
    };
    syncAsync();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') syncAsync();
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  const handleRequest = async (kind: CkcPermissionKind) => {
    setBusyKind(kind);
    try {
      const next = await requestCkcPermission(kind);
      setSummary((prev) => ({ ...prev, [kind]: next }));
      if (next === 'blocked') {
        await openAppPermissionSettings();
      }
    } finally {
      setBusyKind(null);
    }
  };

  return (
    <ScreenShell
      showBack
      title="App Permissions"
      subtitle="Transparent privacy control for CKC features"
    >
      <GlassCard goldBorder style={styles.introCard}>
        <Text style={[styles.introTitle, { color: palette.text }]}>
          You remain in full control
        </Text>
        <Text style={[styles.introBody, { color: palette.textMuted }]}>
          Optional permissions never block tournaments, live standings, or your CKC Player ID.
          Grant Camera or Microphone only when you need scanning, profile photos, or CKC Team Connect.
        </Text>
      </GlassCard>

      {SPECS.map((item) => {
        const status = summary[item.kind];
        return (
          <GlassCard key={item.kind} goldBorder={status === 'granted'} style={styles.card}>
            <View style={styles.headerRow}>
              <View
                style={[
                  styles.iconBox,
                  { backgroundColor: palette.goldSoft, borderColor: palette.borderGold },
                ]}
              >
                <Ionicons name={item.icon} size={22} color={palette.goldBright} />
              </View>
              <View style={styles.headerText}>
                <Text style={[styles.cardTitle, { color: palette.text }]}>{item.title}</Text>
                <StatusPill label={stateLabel(status)} tone={stateTone(status)} />
              </View>
            </View>

            <Text style={[styles.purpose, { color: palette.textMuted }]}>{item.purpose}</Text>

            <View style={styles.usesList}>
              {item.uses.map((u) => (
                <View key={u} style={styles.useItem}>
                  <Ionicons name="checkmark-circle-outline" size={14} color={palette.goldBright} />
                  <Text style={[styles.useText, { color: palette.text }]}>{u}</Text>
                </View>
              ))}
            </View>

            {status === 'granted' ? (
              <SpringButton
                title="Manage in Android Settings"
                variant="outline"
                onPress={() => openAppPermissionSettings()}
              />
            ) : status === 'blocked' ? (
              <SpringButton
                title="Open Device Settings to Enable"
                onPress={() => openAppPermissionSettings()}
              />
            ) : (
              <SpringButton
                title={busyKind === item.kind ? 'Requesting...' : `Allow ${item.title.split(' ')[0]}`}
                loading={busyKind === item.kind}
                onPress={() => handleRequest(item.kind)}
              />
            )}
          </GlassCard>
        );
      })}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  introCard: { gap: 6 },
  introTitle: { fontSize: 16, fontWeight: '800' },
  introBody: { fontSize: 13, lineHeight: 19 },
  card: { gap: 12 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1, gap: 4, alignItems: 'flex-start' },
  cardTitle: { fontSize: 15.5, fontWeight: '800' },
  purpose: { fontSize: 13, lineHeight: 19 },
  usesList: { gap: 6 },
  useItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  useText: { fontSize: 12.5, flex: 1 },
});
