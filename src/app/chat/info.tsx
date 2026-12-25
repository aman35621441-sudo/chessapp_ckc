import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CKC_CHAT, formatChatLastSeen, getChatTheme } from '@/components/chat/chatTheme';
import { TeamConnectCallModal, type ActiveCallSession } from '@/components/TeamConnectCallModal';
import { ckcApi } from '@/services/apiClient';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import { getInitials } from '@/utils/format';

export default function ChatInfoScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isDark } = useTheme();
  const theme = getChatTheme(isDark);
  const user = useAuthStore((s) => s.user);

  const [busy, setBusy] = useState(false);
  const [activeCall, setActiveCall] = useState<ActiveCallSession | null>(null);

  const { data: boot } = useQuery({
    queryKey: ['ckc-connect-v2-bootstrap'],
    queryFn: ckcApi.getConnectV2Bootstrap,
    staleTime: 20_000,
  });

  const { data: msgData } = useQuery({
    queryKey: ['ckc-connect-v2-msgs', id],
    queryFn: () => ckcApi.getConnectV2Messages(String(id)),
    enabled: Boolean(id),
  });

  const conv = useMemo(
    () => boot?.conversations.find((c) => c.id === id) ?? null,
    [boot?.conversations, id],
  );

  const peer = useMemo(
    () => (conv?.type === 'dm' ? boot?.directory.find((d) => d.id === conv.peerUserId) ?? null : null),
    [conv, boot?.directory],
  );

  const sharedMedia = useMemo(() => {
    const items: { id: string; kind: string; fileName: string; sizeBytes: number }[] = [];
    for (const m of msgData?.messages ?? []) {
      for (const a of m.attachments ?? []) {
        items.push({ id: a.id, kind: a.kind, fileName: a.fileName, sizeBytes: a.sizeBytes });
      }
    }
    return items;
  }, [msgData?.messages]);

  const callTargets = useMemo(() => {
    if (!conv) return [];
    if (conv.type === 'dm' && conv.peerUserId) return [conv.peerUserId];
    return conv.members.map((m) => m.userId).filter((uid) => uid !== user?.id);
  }, [conv, user?.id]);

  const handleStartCall = async (callType: 'audio' | 'video') => {
    if (!conv || callTargets.length === 0) return;
    try {
      const res = await ckcApi.initiateConnectV2Call({
        conversationId: conv.id,
        calleeUserIds: callTargets,
        callType,
        isGroup: conv.type !== 'dm',
      });
      const raw = res as unknown as {
        call?: { id?: string; started_at?: string; ice_servers_json?: { urls: string | string[] }[] };
        iceServers?: { urls: string | string[] }[];
      };
      if (raw.call?.id) {
        setActiveCall({
          id: raw.call.id,
          roomName: conv.title,
          callType,
          startedByName: user?.fullName || 'CKC Staff',
          startedByUserId: user?.id,
          isIncoming: false,
          status: 'initiated',
          iceServers: raw.iceServers ?? raw.call.ice_servers_json ?? [{ urls: 'stun:stun.l.google.com:19302' }],
          participants: conv.members.map((m) => ({ userId: m.userId, name: m.fullName, role: m.role })),
          startedAt: raw.call.started_at || new Date().toISOString(),
        });
      }
    } catch (err) {
      Alert.alert('Call Failed', err instanceof Error ? err.message : 'Unable to start call.');
    }
  };

  const togglePref = async (patch: { isMuted?: boolean; isPinned?: boolean; isArchived?: boolean }) => {
    if (!conv || busy) return;
    setBusy(true);
    try {
      await ckcApi.updateConnectV2ConversationPrefs(conv.id, patch);
      await queryClient.invalidateQueries({ queryKey: ['ckc-connect-v2-bootstrap'] });
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveGroup = () => {
    if (!conv || conv.type === 'dm') return;
    Alert.alert('Leave Group?', `Leave "${conv.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: async () => {
          await ckcApi.updateConnectGroup(conv.id, { leaveGroup: true }).catch(() => undefined);
          await queryClient.invalidateQueries({ queryKey: ['ckc-connect-v2-bootstrap'] });
          router.replace('/(staff)/connect' as never);
        },
      },
    ]);
  };

  if (!conv) {
    return (
      <View style={[styles.root, styles.center, { backgroundColor: theme.bg, paddingTop: insets.top }]}>
        <ActivityIndicator color={CKC_CHAT.gold} />
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.bg, paddingTop: insets.top }]}>
      <View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <Pressable onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: theme.text }]}>
          {conv.type === 'dm' ? 'Contact Info' : 'Group Info'}
        </Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: Math.max(28, insets.bottom + 16), gap: 14 }}>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.bigAvatar}>
            <Text style={styles.bigAvatarText}>{getInitials(conv.title)}</Text>
          </View>
          <Text style={[styles.title, { color: theme.text }]}>{conv.title}</Text>
          <Text style={[styles.sub, { color: theme.muted }]}>
            {peer
              ? `${peer.designation} • ${peer.department} • ${peer.isOnline ? 'Online' : formatChatLastSeen(peer.lastSeenAt)}`
              : `${conv.memberCount} members • ${conv.department ?? 'CKC Team'}`}
          </Text>
          {Boolean(conv.description) && (
            <Text style={[styles.desc, { color: theme.muted }]}>{conv.description}</Text>
          )}

          <View style={styles.actionRow}>
            <Pressable onPress={() => void handleStartCall('audio')} style={[styles.actionBtn, { backgroundColor: CKC_CHAT.goldSoft }]}>
              <Ionicons name="call" size={18} color={CKC_CHAT.gold} />
              <Text style={styles.actionTxt}>Voice</Text>
            </Pressable>
            <Pressable onPress={() => void handleStartCall('video')} style={[styles.actionBtn, { backgroundColor: CKC_CHAT.goldSoft }]}>
              <Ionicons name="videocam" size={18} color={CKC_CHAT.gold} />
              <Text style={styles.actionTxt}>Video</Text>
            </Pressable>
            <Pressable onPress={() => router.back()} style={[styles.actionBtn, { backgroundColor: CKC_CHAT.burgundySoft }]}>
              <Ionicons name="chatbubble" size={18} color={CKC_CHAT.gold} />
              <Text style={styles.actionTxt}>Message</Text>
            </Pressable>
          </View>
        </View>

        <View style={[styles.cardLeft, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.prefRow}>
            <Text style={[styles.prefLabel, { color: theme.text }]}>Mute Notifications</Text>
            <Switch value={conv.isMuted} onValueChange={(v) => void togglePref({ isMuted: v })} />
          </View>
          <View style={styles.prefRow}>
            <Text style={[styles.prefLabel, { color: theme.text }]}>Pin Conversation</Text>
            <Switch value={conv.isPinned} onValueChange={(v) => void togglePref({ isPinned: v })} />
          </View>
          <View style={styles.prefRow}>
            <Text style={[styles.prefLabel, { color: theme.text }]}>Archive Conversation</Text>
            <Switch value={conv.isArchived} onValueChange={(v) => void togglePref({ isArchived: v })} />
          </View>
        </View>

        <View style={[styles.cardLeft, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.sectionTitle, { color: CKC_CHAT.gold }]}>
            Shared Media & Documents ({sharedMedia.length})
          </Text>
          {sharedMedia.length === 0 ? (
            <Text style={{ color: theme.muted, fontSize: 12 }}>No shared files yet.</Text>
          ) : (
            sharedMedia.slice(0, 8).map((item) => (
              <View key={item.id} style={[styles.mediaRow, { borderBottomColor: theme.border }]}>
                <Ionicons
                  name={item.kind === 'image' ? 'image' : item.kind === 'video' ? 'videocam' : 'document-text'}
                  size={16}
                  color={CKC_CHAT.gold}
                />
                <Text style={{ color: theme.text, fontSize: 12, flex: 1 }} numberOfLines={1}>
                  {item.fileName}
                </Text>
                <Text style={{ color: theme.muted, fontSize: 11 }}>{Math.round(item.sizeBytes / 1024)} KB</Text>
              </View>
            ))
          )}
        </View>

        {conv.type !== 'dm' && (
          <View style={[styles.cardLeft, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.sectionTitle, { color: CKC_CHAT.gold }]}>
              Group Members ({conv.members.length})
            </Text>
            {conv.members.map((m) => (
              <View key={m.userId} style={[styles.mediaRow, { borderBottomColor: theme.border }]}>
                <View style={styles.smallAvatar}>
                  <Text style={styles.smallAvatarTxt}>{getInitials(m.fullName)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontSize: 13, fontWeight: '600' }}>{m.fullName}</Text>
                  <Text style={{ color: theme.muted, fontSize: 11 }}>
                    {m.role} {m.role === 'admin' ? '• Group Admin' : ''}
                  </Text>
                </View>
              </View>
            ))}
            {conv.type === 'group' && !conv.isOfficial && (
              <Pressable onPress={handleLeaveGroup} style={styles.leaveBtn}>
                <Ionicons name="exit-outline" size={17} color={CKC_CHAT.danger} />
                <Text style={{ color: CKC_CHAT.danger, fontSize: 13, fontWeight: '700' }}>Leave Group</Text>
              </Pressable>
            )}
          </View>
        )}
      </ScrollView>

      <TeamConnectCallModal
        visible={Boolean(activeCall)}
        call={activeCall}
        currentUserName={user?.fullName || 'CKC Staff'}
        onLeave={() => setActiveCall(null)}
        onEndForAll={async (callId) => {
          await ckcApi.signalConnectV2Call(callId, { signalType: 'state', status: 'ended' }).catch(() => undefined);
          setActiveCall(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  iconBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '700' },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    alignItems: 'center',
    gap: 8,
  },
  cardLeft: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  bigAvatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: CKC_CHAT.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigAvatarText: { color: CKC_CHAT.ivory, fontSize: 24, fontWeight: '800' },
  title: { fontSize: 18, fontWeight: '800', textAlign: 'center' },
  sub: { fontSize: 12, textAlign: 'center' },
  desc: { fontSize: 12, textAlign: 'center', marginTop: 2 },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 12,
  },
  actionTxt: { color: CKC_CHAT.gold, fontSize: 12, fontWeight: '700' },
  prefRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  prefLabel: { fontSize: 14, fontWeight: '600' },
  sectionTitle: { fontSize: 12, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase' },
  mediaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  smallAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: CKC_CHAT.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallAvatarTxt: { color: CKC_CHAT.ivory, fontSize: 11, fontWeight: '700' },
  leaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    marginTop: 4,
  },
});
