import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import { TeamConnectCallModal, type ActiveCallSession } from '@/components/TeamConnectCallModal';
import { ckcApi } from '@/services/apiClient';
import { connectEnterpriseApi, type WorkspaceMeeting } from '@/services/connectEnterpriseApi';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';

interface StaffContact {
  id: string;
  fullName: string;
  role: string;
  designation?: string | null;
  department?: string | null;
  online?: boolean;
}

interface CallHistoryRow {
  id: string;
  caller_name?: string;
  call_type?: 'audio' | 'video';
  status?: string;
  duration_seconds?: number;
  started_at?: string;
}

export default function StaffCallsScreen() {
  const { palette } = useTheme();
  const user = useAuthStore((s) => s.user);
  const [directory, setDirectory] = useState<StaffContact[]>([]);
  const [history, setHistory] = useState<CallHistoryRow[]>([]);
  const [meetings, setMeetings] = useState<WorkspaceMeeting[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [activeCall, setActiveCall] = useState<ActiveCallSession | null>(null);

  const loadCallsData = useCallback(async () => {
    try {
      const [boot, mtg] = await Promise.all([
        ckcApi.getConnectV2Bootstrap().catch(() => null),
        connectEnterpriseApi.getMeetings().catch(() => ({ meetings: [] })),
      ]);
      if (boot) {
        const dir = Array.isArray((boot as { directory?: unknown[] }).directory)
          ? ((boot as { directory: StaffContact[] }).directory)
          : [];
        setDirectory(dir.filter((d) => d.id !== user?.id));
        const hist = Array.isArray((boot as { callHistory?: unknown[] }).callHistory)
          ? ((boot as { callHistory: CallHistoryRow[] }).callHistory)
          : [];
        setHistory(hist);
      }
      setMeetings(mtg.meetings ?? []);
    } finally {
      setRefreshing(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadCallsData();
  }, [loadCallsData]);

  const startCall = async (targets: StaffContact[], callType: 'audio' | 'video') => {
    if (targets.length === 0) return;
    try {
      const res = await ckcApi.initiateConnectV2Call({
        calleeUserIds: targets.map((t) => t.id),
        callType,
        isGroup: targets.length > 1,
      });
      const raw = res as unknown as {
        call?: { id?: string; started_at?: string; ice_servers_json?: { urls: string | string[] }[] };
        iceServers?: { urls: string | string[] }[];
      };
      if (raw.call?.id) {
        setActiveCall({
          id: raw.call.id,
          roomName: targets.length > 1 ? `Group Call (${targets.length + 1})` : (targets[0]?.fullName ?? 'Staff'),
          callType,
          startedByName: user?.fullName || 'CKC Staff',
          startedByUserId: user?.id,
          isIncoming: false,
          status: 'initiated',
          iceServers: raw.iceServers ?? raw.call.ice_servers_json ?? [{ urls: 'stun:stun.l.google.com:19302' }],
          participants: targets.map((t) => ({ userId: t.id, name: t.fullName, role: t.role })),
          startedAt: raw.call.started_at || new Date().toISOString(),
        });
      }
    } catch {
      // Handled gracefully
    }
  };

  return (
    <ScreenShell
      title="Calls & Meetings"
      subtitle="CKC Connect Voice & Video Hub"
      refreshing={refreshing}
      onRefresh={() => void loadCallsData()}
    >
      <GlassCard goldBorder style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>Quick Group Meeting</Text>
          <StatusPill label={`${directory.filter((d) => d.online).length} Online`} tone="success" />
        </View>
        <View style={styles.actionRow}>
          <SpringButton
            title="Group Voice"
            variant="outline"
            disabled={directory.length === 0}
            onPress={() => void startCall(directory.slice(0, 4), 'audio')}
          />
          <SpringButton
            title="Group Video"
            disabled={directory.length === 0}
            onPress={() => void startCall(directory.slice(0, 4), 'video')}
          />
        </View>
      </GlassCard>

      {meetings.length > 0 ? (
        <GlassCard style={styles.card}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>Scheduled Meetings</Text>
          {meetings.slice(0, 5).map((m) => (
            <View key={m.id} style={[styles.itemRow, { borderColor: palette.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, { color: palette.text }]}>{m.title}</Text>
                <Text style={[styles.itemMeta, { color: palette.textMuted }]}>
                  {new Date(m.scheduled_at).toLocaleString()} • {m.duration_minutes}m ({m.call_type})
                </Text>
              </View>
              <SpringButton
                title="Join"
                onPress={() => void startCall(directory.slice(0, 3), m.call_type)}
              />
            </View>
          ))}
        </GlassCard>
      ) : null}

      <GlassCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Staff Directory</Text>
        {directory.map((member) => (
          <View key={member.id} style={[styles.itemRow, { borderColor: palette.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.itemTitle, { color: palette.text }]}>{member.fullName}</Text>
              <Text style={[styles.itemMeta, { color: palette.textMuted }]}>
                {member.designation || member.role} {member.online ? '• Online' : ''}
              </Text>
            </View>
            <View style={styles.iconBtns}>
              <Pressable
                onPress={() => void startCall([member], 'audio')}
                style={[styles.circleBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
              >
                <Ionicons name="call" size={18} color={palette.gold} />
              </Pressable>
              <Pressable
                onPress={() => void startCall([member], 'video')}
                style={[styles.circleBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
              >
                <Ionicons name="videocam" size={18} color={palette.gold} />
              </Pressable>
            </View>
          </View>
        ))}
        {directory.length === 0 ? (
          <Text style={[styles.empty, { color: palette.textMuted }]}>No staff contacts available.</Text>
        ) : null}
      </GlassCard>

      <GlassCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Recent Call History</Text>
        {history.slice(0, 12).map((h) => (
          <View key={h.id} style={[styles.itemRow, { borderColor: palette.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.itemTitle, { color: palette.text }]}>
                {h.caller_name || 'Staff Call'} ({h.call_type || 'audio'})
              </Text>
              <Text style={[styles.itemMeta, { color: palette.textMuted }]}>
                {h.status} • {h.duration_seconds ?? 0}s
              </Text>
            </View>
            <StatusPill
              label={h.status || 'ended'}
              tone={h.status === 'missed' || h.status === 'declined' ? 'danger' : 'neutral'}
            />
          </View>
        ))}
        {history.length === 0 ? (
          <Text style={[styles.empty, { color: palette.textMuted }]}>No calls recorded yet.</Text>
        ) : null}
      </GlassCard>

      <TeamConnectCallModal
        visible={Boolean(activeCall)}
        call={activeCall}
        currentUserName={user?.fullName || 'CKC Staff'}
        onLeave={() => {
          setActiveCall(null);
          void loadCallsData();
        }}
        onEndForAll={async (callId) => {
          await ckcApi.signalConnectV2Call(callId, { signalType: 'state', status: 'ended' }).catch(() => undefined);
          setActiveCall(null);
          void loadCallsData();
        }}
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 14 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginBottom: 8 },
  actionRow: { flexDirection: 'row', gap: 10 },
  itemRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, gap: 10 },
  itemTitle: { fontSize: 14, fontWeight: '700' },
  itemMeta: { fontSize: 12, marginTop: 2 },
  iconBtns: { flexDirection: 'row', gap: 8 },
  circleBtn: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { fontSize: 12, paddingVertical: 8 },
});
