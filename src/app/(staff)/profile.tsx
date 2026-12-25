import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import { connectEnterpriseApi, type HrAttendanceRecord } from '@/services/connectEnterpriseApi';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';

export default function StaffProfileScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const user = useAuthStore((s) => s.user);
  const signOut = useAuthStore((s) => s.signOut);

  const [attendance, setAttendance] = useState<HrAttendanceRecord[]>([]);
  const [sessions, setSessions] = useState<
    { id: string; device_label: string | null; issued_at: string; revoked_at: string | null }[]
  >([]);
  const [currentSid, setCurrentSid] = useState<string | null>(null);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadProfileData = useCallback(async () => {
    try {
      const [att, sess] = await Promise.all([
        connectEnterpriseApi.getAttendance().catch(() => ({ attendance: [] })),
        connectEnterpriseApi.getSessions().catch(() => ({ currentSessionId: null, sessions: [] })),
      ]);
      setAttendance(att.attendance ?? []);
      setSessions(sess.sessions ?? []);
      setCurrentSid(sess.currentSessionId ?? null);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadProfileData();
  }, [loadProfileData]);

  const openShift = attendance.find((a) => !a.check_out_at);

  const handleAttendanceToggle = async () => {
    setBusy(true);
    try {
      if (openShift) {
        await connectEnterpriseApi.checkOut();
      } else {
        await connectEnterpriseApi.checkIn();
      }
      await loadProfileData();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenShell
      title="Staff Profile"
      subtitle="Digital ID, Attendance & Security"
      refreshing={refreshing}
      onRefresh={() => void loadProfileData()}
    >
      <GlassCard goldBorder style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={[styles.name, { color: palette.text }]}>{user?.fullName || 'CKC Staff'}</Text>
          <StatusPill label={user?.role?.toUpperCase() || 'STAFF'} tone="gold" />
        </View>
        <Text style={[styles.meta, { color: palette.textMuted }]}>CKC ID: {user?.ckcPlayerId}</Text>
        <Text style={[styles.meta, { color: palette.textMuted }]}>{user?.email}</Text>
        <View style={{ marginTop: 12 }}>
          <SpringButton
            title={openShift ? 'Check Out (End Shift)' : 'Check In (Start Shift)'}
            loading={busy}
            onPress={() => void handleAttendanceToggle()}
          />
        </View>
      </GlassCard>

      <GlassCard style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>Staff 2FA Protection</Text>
            <Text style={[styles.meta, { color: palette.textMuted }]}>
              Require secondary OTP verification on new staff logins
            </Text>
          </View>
          <Switch
            value={twoFactorEnabled}
            onValueChange={(val) => {
              setTwoFactorEnabled(val);
              void connectEnterpriseApi.toggle2fa(val).catch(() => setTwoFactorEnabled(!val));
            }}
          />
        </View>
      </GlassCard>

      <GlassCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Active & Recent Sessions</Text>
        {sessions.slice(0, 5).map((s) => (
          <View key={s.id} style={[styles.sessRow, { borderColor: palette.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.meta, { color: palette.text, fontWeight: '700' }]}>
                {s.device_label || 'CKC Device'}
              </Text>
              <Text style={[styles.meta, { color: palette.textMuted }]}>
                {new Date(s.issued_at).toLocaleString()}
              </Text>
            </View>
            <StatusPill
              label={s.id === currentSid ? 'Current' : s.revoked_at ? 'Revoked' : 'Active'}
              tone={s.id === currentSid ? 'success' : s.revoked_at ? 'danger' : 'neutral'}
            />
          </View>
        ))}
      </GlassCard>

      <GlassCard style={styles.card}>
        <View style={{ gap: 10 }}>
          <SpringButton
            title="Switch to Player Portal"
            variant="outline"
            onPress={() => router.replace('/(player)')}
          />
          <SpringButton
            title="Sign Out"
            variant="outline"
            onPress={() => void signOut().then(() => router.replace('/auth/sign-in'))}
          />
        </View>
      </GlassCard>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 14 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  name: { fontSize: 18, fontWeight: '800' },
  sectionTitle: { fontSize: 15, fontWeight: '800', marginBottom: 6 },
  meta: { fontSize: 12, marginTop: 2 },
  sessRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderTopWidth: 1, gap: 8 },
});
