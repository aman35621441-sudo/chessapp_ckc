import { Ionicons } from '@expo/vector-icons';
import {
  RecordingPresets,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioRecorder,
} from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { VideoView, useVideoPlayer } from 'expo-video';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import {
  CKC_CHAT,
  formatChatDateLabel,
  formatChatLastSeen,
  formatChatTime,
  getChatTheme,
} from '@/components/chat/chatTheme';
import { TeamConnectCallModal, type ActiveCallSession } from '@/components/TeamConnectCallModal';
import { ApiError, ckcApi, getStoredAuthToken, resolveApiBaseUrl } from '@/services/apiClient';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import { getInitials } from '@/utils/format';

interface LocalQueuedMsg {
  clientMsgId: string;
  conversationId: string;
  bodyText: string;
  replyToId?: string | null;
  status: 'sending' | 'failed';
  createdAt: string;
}

const QUICK_EMOJIS = ['😀', '😂', '❤️', '👍', '🙏', '♟️', '🏆', '🔥', '👏', '✅', '🎉', '🤝'];

export default function ChatThreadScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const convId = String(id || '');

  const { isDark } = useTheme();
  const theme = getChatTheme(isDark);
  const user = useAuthStore((s) => s.user);

  const listRef = useRef<FlatList<Record<string, unknown>>>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  useEffect(() => {
    getStoredAuthToken().then((t) => setAccessToken(t)).catch(() => undefined);
  }, []);

  const [draftText, setDraftText] = useState('');
  const [showEmojiBar, setShowEmojiBar] = useState(false);
  const [showAttachSheet, setShowAttachSheet] = useState(false);
  const [showMenuSheet, setShowMenuSheet] = useState(false);
  const [showThreadSearch, setShowThreadSearch] = useState(false);
  const [threadSearch, setThreadSearch] = useState('');
  const [showRecordsModal, setShowRecordsModal] = useState(false);
  const [recordSearch, setRecordSearch] = useState('');

  const [replyTo, setReplyTo] = useState<{ id: string; senderName: string; bodyText: string } | null>(null);
  const [editingMsg, setEditingMsg] = useState<{ id: string; bodyText: string } | null>(null);
  const [selectedMsg, setSelectedMsg] = useState<Record<string, unknown> | null>(null);
  const [forwardingMsg, setForwardingMsg] = useState<Record<string, unknown> | null>(null);
  const [viewerImageUrl, setViewerImageUrl] = useState<string | null>(null);
  const [viewerVideoUrl, setViewerVideoUrl] = useState<string | null>(null);
  const videoPlayer = useVideoPlayer(viewerVideoUrl ? { uri: viewerVideoUrl } : null, (p) => {
    p.play();
  });

  const [queuedMsgs, setQueuedMsgs] = useState<LocalQueuedMsg[]>([]);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [activeCall, setActiveCall] = useState<ActiveCallSession | null>(null);

  // Voice Note Recorder & Player
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [playingUri, setPlayingUri] = useState<string | null>(null);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 1.5 | 2>(1);
  const audioPlayer = useAudioPlayer(playingUri ? { uri: playingUri } : null);

  useEffect(() => {
    if (!isRecording) return;
    const t = setInterval(() => setRecordingSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [isRecording]);

  useEffect(() => {
    if (!audioPlayer) return;
    try {
      audioPlayer.setPlaybackRate(playbackSpeed);
    } catch {
      // Unsupported on device
    }
  }, [audioPlayer, playbackSpeed]);

  const { data: boot } = useQuery({
    queryKey: ['ckc-connect-v2-bootstrap'],
    queryFn: ckcApi.getConnectV2Bootstrap,
    staleTime: 20_000,
  });

  const {
    data: msgData,
    isLoading: msgsLoading,
    refetch: refetchMsgs,
  } = useQuery({
    queryKey: ['ckc-connect-v2-msgs', convId],
    queryFn: () => ckcApi.getConnectV2Messages(convId),
    enabled: Boolean(convId),
    refetchInterval: 4000,
  });

  const { data: recordsData } = useQuery({
    queryKey: ['ckc-connect-v2-records', recordSearch],
    queryFn: () => ckcApi.searchConnectV2Records(recordSearch),
    enabled: showRecordsModal,
  });

  useEffect(() => {
    if (!convId || !msgData?.messages?.length) return;
    ckcApi.markConnectV2Read(convId).catch(() => undefined);
  }, [convId, msgData?.messages?.length]);

  const activeConv = useMemo(
    () => boot?.conversations.find((c) => c.id === convId) ?? null,
    [boot?.conversations, convId],
  );

  const peerMember = useMemo(
    () =>
      activeConv?.type === 'dm'
        ? boot?.directory.find((d) => d.id === activeConv.peerUserId) ?? null
        : null,
    [activeConv, boot?.directory],
  );

  const callTargetIds = useMemo(() => {
    if (!activeConv) return [];
    if (activeConv.type === 'dm' && activeConv.peerUserId) return [activeConv.peerUserId];
    return activeConv.members.map((m) => m.userId).filter((uid) => uid !== user?.id);
  }, [activeConv, user?.id]);

  // Chronological list + inverted array for FlatList so bottom is always anchored
  const chronologicalMsgs = useMemo(() => {
    const server = msgData?.messages ?? [];
    const local = queuedMsgs.filter((q) => q.conversationId === convId);
    const merged = [
      ...server,
      ...local.map((q) => ({
        id: q.clientMsgId,
        conversationId: q.conversationId,
        senderUserId: user?.id ?? '',
        senderName: user?.fullName ?? 'You',
        senderRole: user?.role ?? 'staff',
        messageType: 'text',
        bodyText: q.bodyText,
        replyToId: q.replyToId ?? null,
        forwardedFromId: null,
        attachments: [],
        recordRef: null,
        reactions: {},
        mentions: [],
        isPinned: false,
        isEdited: false,
        isDeleted: false,
        isStarred: false,
        deliveryStatus: q.status,
        createdAt: q.createdAt,
        updatedAt: q.createdAt,
        localQueueItem: q,
      })),
    ];
    if (!threadSearch.trim()) return merged;
    const q = threadSearch.trim().toLowerCase();
    return merged.filter((m) => m.bodyText.toLowerCase().includes(q));
  }, [msgData?.messages, queuedMsgs, convId, user, threadSearch]);

  const invertedMsgs = useMemo(() => [...chronologicalMsgs].reverse(), [chronologicalMsgs]);

  const msgById = useMemo(() => {
    const map = new Map<string, (typeof chronologicalMsgs)[number]>();
    for (const m of chronologicalMsgs) map.set(m.id, m);
    return map;
  }, [chronologicalMsgs]);

  const pinnedBanner = useMemo(
    () => (msgData?.messages ?? []).find((m) => m.isPinned && !m.isDeleted) ?? null,
    [msgData?.messages],
  );

  const handleBack = () => {
    if (draftText.trim() && convId) {
      ckcApi.updateConnectV2ConversationPrefs(convId, { draftText }).catch(() => undefined);
    }
    router.back();
  };

  const handleSendText = async () => {
    if (!convId) return;
    const text = draftText.trim();
    if (!text) return;

    if (editingMsg) {
      const targetId = editingMsg.id;
      setEditingMsg(null);
      setDraftText('');
      await ckcApi.patchConnectV2Message(targetId, { action: 'edit', bodyText: text });
      await refetchMsgs();
      return;
    }

    const clientMsgId = `ckc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const newQueued: LocalQueuedMsg = {
      clientMsgId,
      conversationId: convId,
      bodyText: text,
      replyToId: replyTo?.id ?? null,
      status: 'sending',
      createdAt: new Date().toISOString(),
    };

    setQueuedMsgs((prev) => [...prev, newQueued]);
    setDraftText('');
    setReplyTo(null);
    setShowEmojiBar(false);
    ckcApi.updateConnectV2ConversationPrefs(convId, { draftText: '' }).catch(() => undefined);

    try {
      await ckcApi.sendConnectV2Message(convId, {
        clientMsgId,
        messageType: 'text',
        bodyText: text,
        replyToId: newQueued.replyToId,
      });
      setQueuedMsgs((prev) => prev.filter((q) => q.clientMsgId !== clientMsgId));
      await Promise.all([
        refetchMsgs(),
        queryClient.invalidateQueries({ queryKey: ['ckc-connect-v2-bootstrap'] }),
      ]);
    } catch {
      setQueuedMsgs((prev) =>
        prev.map((q) => (q.clientMsgId === clientMsgId ? { ...q, status: 'failed' } : q)),
      );
    }
  };

  const handleRetryQueued = async (item: LocalQueuedMsg) => {
    setQueuedMsgs((prev) =>
      prev.map((q) => (q.clientMsgId === item.clientMsgId ? { ...q, status: 'sending' } : q)),
    );
    try {
      await ckcApi.sendConnectV2Message(item.conversationId, {
        clientMsgId: item.clientMsgId,
        messageType: 'text',
        bodyText: item.bodyText,
        replyToId: item.replyToId,
      });
      setQueuedMsgs((prev) => prev.filter((q) => q.clientMsgId !== item.clientMsgId));
      await refetchMsgs();
    } catch {
      setQueuedMsgs((prev) =>
        prev.map((q) => (q.clientMsgId === item.clientMsgId ? { ...q, status: 'failed' } : q)),
      );
    }
  };

  const handlePickMedia = async (mode: 'camera' | 'gallery') => {
    setShowAttachSheet(false);
    if (!convId) return;
    try {
      if (mode === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permission Required', 'Allow camera access to capture photos.');
          return;
        }
      }
      const res =
        mode === 'camera'
          ? await ImagePicker.launchCameraAsync({ quality: 0.75, base64: true })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images', 'videos'],
              quality: 0.75,
              base64: true,
            });
      if (res.canceled || !res.assets[0]) return;
      const asset = res.assets[0];
      const base64 =
        asset.base64 ??
        (await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.Base64 }));
      const isVideo = asset.type === 'video';
      await ckcApi.sendConnectV2Message(convId, {
        clientMsgId: `media_${Date.now()}`,
        messageType: isVideo ? 'video' : 'image',
        bodyText: '',
        attachments: [
          {
            kind: isVideo ? 'video' : 'image',
            fileName: asset.fileName ?? (isVideo ? 'video.mp4' : 'photo.jpg'),
            mimeType: asset.mimeType ?? (isVideo ? 'video/mp4' : 'image/jpeg'),
            dataBase64: base64,
          },
        ],
      });
      await refetchMsgs();
    } catch (err) {
      Alert.alert('Upload Failed', err instanceof ApiError ? err.message : 'Unable to send media.');
    }
  };

  const handlePickDocument = async () => {
    setShowAttachSheet(false);
    if (!convId) return;
    try {
      const res = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
      if (res.canceled || !res.assets[0]) return;
      const doc = res.assets[0];
      if ((doc.size ?? 0) > 8 * 1024 * 1024) {
        Alert.alert('File Too Large', 'Maximum document size is 8 MB.');
        return;
      }
      const base64 = await FileSystem.readAsStringAsync(doc.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      await ckcApi.sendConnectV2Message(convId, {
        clientMsgId: `doc_${Date.now()}`,
        messageType: 'document',
        bodyText: '',
        attachments: [
          {
            kind: 'document',
            fileName: doc.name,
            mimeType: doc.mimeType ?? 'application/pdf',
            dataBase64: base64,
          },
        ],
      });
      await refetchMsgs();
    } catch (err) {
      Alert.alert('Upload Failed', err instanceof ApiError ? err.message : 'Unable to send document.');
    }
  };

  const handleStartVoiceRecord = async () => {
    if (!convId || isRecording) return;
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecordingSec(0);
      setIsRecording(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    } catch {
      Alert.alert('Microphone Error', 'Allow microphone access to record voice notes.');
    }
  };

  const handleCancelVoiceRecord = async () => {
    if (!isRecording) return;
    setIsRecording(false);
    try {
      await recorder.stop();
    } catch {
      // Ignore cleanup error
    }
  };

  const handleSendVoiceRecord = async () => {
    if (!convId || !isRecording) return;
    setIsRecording(false);
    try {
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri) return;
      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      await ckcApi.sendConnectV2Message(convId, {
        clientMsgId: `voice_${Date.now()}`,
        messageType: 'voice_note',
        bodyText: '',
        attachments: [
          {
            kind: 'voice_note',
            fileName: `voice_${Date.now()}.m4a`,
            mimeType: 'audio/mp4',
            dataBase64: base64,
            durationSec: Math.max(1, recordingSec),
          },
        ],
      });
      await refetchMsgs();
    } catch {
      Alert.alert('Voice Note Failed', 'Could not send voice note.');
    }
  };

  const handlePlayVoiceNote = async (mediaPath: string) => {
    const fullUrl = `${resolveApiBaseUrl()}${mediaPath}`;
    if (playingUri === fullUrl && audioPlayer.playing) {
      audioPlayer.pause();
      return;
    }
    setPlayingUri(fullUrl);
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    setTimeout(() => {
      try {
        audioPlayer.play();
      } catch {
        // Player initializing
      }
    }, 150);
  };

  const handleDownloadAttachment = async (att: { fileName: string; mediaPath: string }) => {
    try {
      const url = `${resolveApiBaseUrl()}${att.mediaPath}`;
      const localPath = `${FileSystem.cacheDirectory}${att.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      await FileSystem.downloadAsync(url, localPath, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(localPath);
      } else {
        Alert.alert('Downloaded', `Saved ${att.fileName}`);
      }
    } catch {
      Alert.alert('Download Failed', 'Could not download attachment.');
    }
  };

  const handleStartCall = async (callType: 'audio' | 'video') => {
    if (callTargetIds.length === 0) return;
    try {
      const res = await ckcApi.initiateConnectV2Call({
        conversationId: convId,
        calleeUserIds: callTargetIds,
        callType,
        isGroup: activeConv?.type !== 'dm',
      });
      const raw = res as unknown as {
        call?: { id?: string; started_at?: string; ice_servers_json?: { urls: string | string[] }[] };
        iceServers?: { urls: string | string[] }[];
      };
      if (raw.call?.id) {
        setActiveCall({
          id: raw.call.id,
          roomName: activeConv?.title ?? 'CKC Call',
          callType,
          startedByName: user?.fullName || 'CKC Staff',
          startedByUserId: user?.id,
          isIncoming: false,
          status: 'initiated',
          iceServers: raw.iceServers ?? raw.call.ice_servers_json ?? [{ urls: 'stun:stun.l.google.com:19302' }],
          participants: (activeConv?.members ?? []).map((m) => ({
            userId: m.userId,
            name: m.fullName,
            role: m.role,
          })),
          startedAt: raw.call.started_at || new Date().toISOString(),
        });
      }
    } catch (err) {
      Alert.alert('Call Failed', err instanceof ApiError ? err.message : 'Unable to start call.');
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: theme.bg, paddingTop: insets.top }]}
      behavior="padding"
      keyboardVerticalOffset={0}
    >
      {/* Compact Chat Header */}
      <View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <Pressable onPress={handleBack} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </Pressable>

        <Pressable
          onPress={() => router.push(`/chat/info?id=${encodeURIComponent(convId)}` as never)}
          style={styles.headerProfile}
        >
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{getInitials(activeConv?.title ?? 'CK')}</Text>
            {peerMember?.isOnline && <View style={styles.onlineDot} />}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
              {activeConv?.title ?? 'Conversation'}
            </Text>
            <Text style={[styles.sub, { color: theme.muted }]} numberOfLines={1}>
              {peerMember
                ? peerMember.isOnline
                  ? 'Online'
                  : formatChatLastSeen(peerMember.lastSeenAt)
                : `${activeConv?.memberCount ?? 0} members • ${activeConv?.department ?? 'Team'}`}
            </Text>
          </View>
        </Pressable>

        {callTargetIds.length > 0 && (
          <>
            <Pressable onPress={() => void handleStartCall('video')} style={styles.iconBtn}>
              <Ionicons name="videocam-outline" size={21} color={CKC_CHAT.gold} />
            </Pressable>
            <Pressable onPress={() => void handleStartCall('audio')} style={styles.iconBtn}>
              <Ionicons name="call-outline" size={19} color={CKC_CHAT.gold} />
            </Pressable>
          </>
        )}
        <Pressable onPress={() => setShowMenuSheet(true)} style={styles.iconBtn}>
          <Ionicons name="ellipsis-vertical" size={19} color={theme.text} />
        </Pressable>
      </View>

      {showThreadSearch && (
        <View style={[styles.searchBar, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
          <Ionicons name="search" size={16} color={theme.muted} />
          <TextInput
            value={threadSearch}
            onChangeText={setThreadSearch}
            placeholder="Search messages..."
            placeholderTextColor={theme.muted}
            style={[styles.searchInput, { color: theme.text }]}
          />
          <Pressable
            onPress={() => {
              setThreadSearch('');
              setShowThreadSearch(false);
            }}
          >
            <Ionicons name="close" size={18} color={theme.muted} />
          </Pressable>
        </View>
      )}

      {pinnedBanner && (
        <View style={[styles.pinnedBar, { backgroundColor: CKC_CHAT.goldSoft, borderBottomColor: theme.border }]}>
          <Ionicons name="pin" size={14} color={CKC_CHAT.gold} />
          <Text style={{ color: theme.text, fontSize: 12, flex: 1 }} numberOfLines={1}>
            {pinnedBanner.bodyText}
          </Text>
        </View>
      )}

      {/* Inverted Message List — Latest message anchored above composer */}
      <View style={{ flex: 1 }}>
        {msgsLoading ? (
          <View style={styles.center}>
            <ActivityIndicator color={CKC_CHAT.gold} />
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={invertedMsgs as unknown as Record<string, unknown>[]}
            inverted
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 10, gap: 6, flexGrow: 1, justifyContent: invertedMsgs.length === 0 ? 'center' : 'flex-start' }}
            onScroll={(e) => {
              const offsetY = e.nativeEvent.contentOffset.y;
              setShowScrollBottom(offsetY > 180);
            }}
            scrollEventThrottle={100}
            ListEmptyComponent={
              <View style={styles.center}>
                <Ionicons name="chatbubbles-outline" size={38} color={CKC_CHAT.gold} />
                <Text style={[styles.emptyTitle, { color: theme.text }]}>No messages yet</Text>
                <Text style={[styles.emptySub, { color: theme.muted }]}>
                  Say hi, share a document, or start a call.
                </Text>
              </View>
            }
            renderItem={({ item, index }) => {
              const msg = item as unknown as (typeof chronologicalMsgs)[number];
              const isMe = msg.senderUserId === user?.id;
              const older = index < invertedMsgs.length - 1 ? (invertedMsgs[index + 1] as unknown as (typeof chronologicalMsgs)[number]) : null;
              const showDate = !older || formatChatDateLabel(older.createdAt) !== formatChatDateLabel(msg.createdAt);
              const queued = (msg as { localQueueItem?: LocalQueuedMsg }).localQueueItem;
              const quoted = msg.replyToId ? msgById.get(msg.replyToId) : null;
              const isShortInline =
                Boolean(msg.bodyText) &&
                msg.bodyText.length <= 36 &&
                !msg.bodyText.includes('\n') &&
                msg.attachments.length === 0 &&
                !msg.recordRef &&
                !quoted &&
                Object.keys(msg.reactions ?? {}).length === 0;

              return (
                <View>
                  <Pressable
                    onLongPress={() => {
                      Haptics.selectionAsync().catch(() => undefined);
                      setSelectedMsg(item);
                    }}
                    onPress={() => {
                      if (queued?.status === 'failed') {
                        Alert.alert('Message Failed', 'Retry sending this message?', [
                          {
                            text: 'Remove',
                            style: 'destructive',
                            onPress: () =>
                              setQueuedMsgs((prev) => prev.filter((q) => q.clientMsgId !== queued.clientMsgId)),
                          },
                          { text: 'Retry', onPress: () => void handleRetryQueued(queued) },
                        ]);
                      }
                    }}
                    style={[
                      styles.bubble,
                      isMe
                        ? { alignSelf: 'flex-end', backgroundColor: theme.bubbleMe }
                        : {
                            alignSelf: 'flex-start',
                            backgroundColor: theme.bubbleOther,
                            borderColor: theme.border,
                            borderWidth: 1,
                          },
                    ]}
                  >
                    {!isMe && activeConv?.type !== 'dm' && (
                      <Text style={styles.senderTag}>{msg.senderName}</Text>
                    )}

                    {quoted && (
                      <Pressable
                        onPress={() => {
                          const targetIdx = invertedMsgs.findIndex((x) => String(x.id) === quoted.id);
                          if (targetIdx >= 0) listRef.current?.scrollToIndex({ index: targetIdx, animated: true });
                        }}
                        style={styles.quoteBox}
                      >
                        <Text style={styles.quoteAuthor}>{quoted.senderName}</Text>
                        <Text style={styles.quoteBody} numberOfLines={1}>
                          {quoted.bodyText || 'Attachment'}
                        </Text>
                      </Pressable>
                    )}

                    {msg.attachments.map((att) => {
                      if (att.kind === 'image') {
                        const uri = `${resolveApiBaseUrl()}${att.mediaPath}`;
                        return (
                          <Pressable key={att.id} onPress={() => setViewerImageUrl(uri)}>
                            <Image source={{ uri }} style={styles.msgImage} resizeMode="cover" />
                          </Pressable>
                        );
                      }
                      if (att.kind === 'video') {
                        const uri = `${resolveApiBaseUrl()}${att.mediaPath}`;
                        return (
                          <Pressable key={att.id} onPress={() => setViewerVideoUrl(uri)} style={styles.docBox}>
                            <Ionicons name="videocam" size={19} color={CKC_CHAT.gold} />
                            <View style={{ flex: 1 }}>
                              <Text style={{ color: isMe ? CKC_CHAT.white : theme.text, fontSize: 12, fontWeight: '600' }} numberOfLines={1}>
                                {att.fileName}
                              </Text>
                              <Text style={{ color: CKC_CHAT.gold, fontSize: 10 }}>Tap to play video</Text>
                            </View>
                          </Pressable>
                        );
                      }
                      if (att.kind === 'voice_note') {
                        return (
                          <View key={att.id} style={styles.voiceRow}>
                            <Pressable onPress={() => void handlePlayVoiceNote(att.mediaPath)} style={styles.playCircle}>
                              <Ionicons name="play" size={15} color={CKC_CHAT.black} />
                            </Pressable>
                            <View style={{ flex: 1 }}>
                              <Text style={{ color: isMe ? CKC_CHAT.white : theme.text, fontSize: 12, fontWeight: '600' }}>
                                Voice • {att.durationSec ?? 1}s
                              </Text>
                              <View style={styles.waveBar} />
                            </View>
                            <Pressable
                              onPress={() => setPlaybackSpeed((s) => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1))}
                              style={styles.speedPill}
                            >
                              <Text style={styles.speedText}>{playbackSpeed}x</Text>
                            </Pressable>
                          </View>
                        );
                      }
                      return (
                        <Pressable
                          key={att.id}
                          onPress={() => void handleDownloadAttachment(att)}
                          style={styles.docBox}
                        >
                          <Ionicons name="document-text" size={19} color={CKC_CHAT.gold} />
                          <View style={{ flex: 1 }}>
                            <Text style={{ color: isMe ? CKC_CHAT.white : theme.text, fontSize: 12, fontWeight: '600' }} numberOfLines={1}>
                              {att.fileName}
                            </Text>
                            <Text style={{ color: CKC_CHAT.gold, fontSize: 10 }}>
                              {Math.round(att.sizeBytes / 1024)} KB • Tap to download
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })}

                    {msg.recordRef && (
                      <Pressable
                        onPress={() => router.push(msg.recordRef!.targetRoute as never)}
                        style={styles.recordCard}
                      >
                        <Text style={styles.recordTag}>CKC • {msg.recordRef.recordType.toUpperCase()}</Text>
                        <Text style={styles.recordTitle}>{msg.recordRef.title}</Text>
                        <Text style={styles.recordSub}>{msg.recordRef.subtitle}</Text>
                      </Pressable>
                    )}

                    {isShortInline ? (
                      <View style={styles.inlineRow}>
                        <Text
                          style={[
                            styles.msgText,
                            { color: isMe ? CKC_CHAT.white : theme.text, fontStyle: msg.isDeleted ? 'italic' : 'normal' },
                          ]}
                        >
                          {msg.bodyText}
                        </Text>
                        <View style={styles.msgMeta}>
                          {msg.isEdited && <Text style={styles.editedTxt}>edited</Text>}
                          <Text style={[styles.timeTxt, { color: isMe ? 'rgba(255,255,255,0.75)' : theme.muted }]}>
                            {formatChatTime(msg.createdAt)}
                          </Text>
                          {isMe && renderDeliveryTick(msg.deliveryStatus)}
                        </View>
                      </View>
                    ) : (
                      <>
                        {Boolean(msg.bodyText) && (
                          <Text
                            style={[
                              styles.msgText,
                              { color: isMe ? CKC_CHAT.white : theme.text, fontStyle: msg.isDeleted ? 'italic' : 'normal' },
                            ]}
                          >
                            {msg.bodyText}
                          </Text>
                        )}
                        {Object.keys(msg.reactions ?? {}).length > 0 && (
                          <View style={styles.reactRow}>
                            {Object.entries(msg.reactions).map(([emoji, users]) => (
                              <Text key={emoji} style={styles.reactChip}>
                                {emoji} {Array.isArray(users) ? users.length : 1}
                              </Text>
                            ))}
                          </View>
                        )}
                        <View style={[styles.msgMeta, { marginTop: 3 }]}>
                          {msg.isStarred && <Ionicons name="star" size={11} color={CKC_CHAT.gold} />}
                          {msg.isEdited && <Text style={styles.editedTxt}>edited</Text>}
                          <Text style={[styles.timeTxt, { color: isMe ? 'rgba(255,255,255,0.75)' : theme.muted }]}>
                            {formatChatTime(msg.createdAt)}
                          </Text>
                          {isMe && renderDeliveryTick(msg.deliveryStatus)}
                        </View>
                      </>
                    )}
                  </Pressable>

                  {showDate && (
                    <View style={styles.datePillWrap}>
                      <Text style={[styles.datePill, { backgroundColor: theme.surfaceAlt, color: theme.muted }]}>
                        {formatChatDateLabel(msg.createdAt)}
                      </Text>
                    </View>
                  )}
                </View>
              );
            }}
          />
        )}

        {showScrollBottom && (
          <Pressable
            onPress={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
            style={[styles.scrollBottomBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Ionicons name="chevron-down" size={20} color={CKC_CHAT.gold} />
          </Pressable>
        )}
      </View>

      {/* Reply / Edit Banner */}
      {(replyTo || editingMsg) && (
        <View style={[styles.replyBar, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: CKC_CHAT.gold, fontSize: 11, fontWeight: '700' }}>
              {editingMsg ? 'Editing message' : `Replying to ${replyTo?.senderName}`}
            </Text>
            <Text style={{ color: theme.muted, fontSize: 12 }} numberOfLines={1}>
              {editingMsg ? editingMsg.bodyText : replyTo?.bodyText}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              setReplyTo(null);
              setEditingMsg(null);
              setDraftText('');
            }}
          >
            <Ionicons name="close" size={18} color={theme.muted} />
          </Pressable>
        </View>
      )}

      {/* Quick Emoji Tray */}
      {showEmojiBar && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={[styles.emojiTray, { backgroundColor: theme.surface, borderTopColor: theme.border }]}
          contentContainerStyle={{ paddingHorizontal: 10, gap: 10, alignItems: 'center' }}
        >
          {QUICK_EMOJIS.map((em) => (
            <Pressable key={em} onPress={() => setDraftText((t) => `${t}${em}`)}>
              <Text style={{ fontSize: 22 }}>{em}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {/* Compact WhatsApp-style Composer */}
      <View
        style={[
          styles.composer,
          {
            backgroundColor: theme.surface,
            borderTopColor: theme.border,
            paddingBottom: Math.max(8, insets.bottom),
          },
        ]}
      >
        {isRecording ? (
          <View style={styles.recordingBar}>
            <Pressable onPress={() => void handleCancelVoiceRecord()} style={styles.compBtn}>
              <Ionicons name="trash-outline" size={20} color={CKC_CHAT.danger} />
            </Pressable>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={styles.recDot} />
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>
                Recording voice note • {recordingSec}s
              </Text>
            </View>
            <Pressable onPress={() => void handleSendVoiceRecord()} style={styles.sendCircle}>
              <Ionicons name="send" size={17} color={CKC_CHAT.black} />
            </Pressable>
          </View>
        ) : (
          <>
            <Pressable onPress={() => setShowEmojiBar((v) => !v)} style={styles.compBtn}>
              <Ionicons name="happy-outline" size={22} color={showEmojiBar ? CKC_CHAT.gold : theme.muted} />
            </Pressable>

            <TextInput
              value={draftText}
              onChangeText={setDraftText}
              placeholder="Message..."
              placeholderTextColor={theme.muted}
              multiline
              style={[styles.compInput, { color: theme.text, backgroundColor: theme.surfaceAlt }]}
            />

            <Pressable onPress={() => setShowAttachSheet(true)} style={styles.compBtn}>
              <Ionicons name="attach" size={22} color={theme.muted} />
            </Pressable>

            {!draftText.trim() && (
              <Pressable onPress={() => void handlePickMedia('camera')} style={styles.compBtn}>
                <Ionicons name="camera-outline" size={21} color={theme.muted} />
              </Pressable>
            )}

            {draftText.trim() ? (
              <Pressable onPress={() => void handleSendText()} style={styles.sendCircle}>
                <Ionicons name="send" size={17} color={CKC_CHAT.black} />
              </Pressable>
            ) : (
              <Pressable onPress={() => void handleStartVoiceRecord()} style={styles.sendCircle}>
                <Ionicons name="mic" size={19} color={CKC_CHAT.black} />
              </Pressable>
            )}
          </>
        )}
      </View>

      {/* Attachment Bottom Sheet */}
      <Modal visible={showAttachSheet} transparent animationType="slide" onRequestClose={() => setShowAttachSheet(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setShowAttachSheet(false)}>
          <View style={[styles.sheetCard, { backgroundColor: theme.surface, paddingBottom: Math.max(16, insets.bottom) }]}>
            <Text style={[styles.sheetTitle, { color: theme.text }]}>Share Attachment</Text>
            <View style={styles.attachGrid}>
              <Pressable onPress={() => void handlePickMedia('camera')} style={styles.attachTile}>
                <View style={[styles.attachIcon, { backgroundColor: CKC_CHAT.burgundy }]}>
                  <Ionicons name="camera" size={22} color={CKC_CHAT.white} />
                </View>
                <Text style={{ color: theme.text, fontSize: 12 }}>Camera</Text>
              </Pressable>
              <Pressable onPress={() => void handlePickMedia('gallery')} style={styles.attachTile}>
                <View style={[styles.attachIcon, { backgroundColor: '#7C3AED' }]}>
                  <Ionicons name="images" size={22} color={CKC_CHAT.white} />
                </View>
                <Text style={{ color: theme.text, fontSize: 12 }}>Gallery</Text>
              </Pressable>
              <Pressable onPress={() => void handlePickDocument()} style={styles.attachTile}>
                <View style={[styles.attachIcon, { backgroundColor: '#2563EB' }]}>
                  <Ionicons name="document-text" size={22} color={CKC_CHAT.white} />
                </View>
                <Text style={{ color: theme.text, fontSize: 12 }}>Document</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setShowAttachSheet(false);
                  setShowRecordsModal(true);
                }}
                style={styles.attachTile}
              >
                <View style={[styles.attachIcon, { backgroundColor: CKC_CHAT.gold }]}>
                  <Ionicons name="folder-open" size={22} color={CKC_CHAT.black} />
                </View>
                <Text style={{ color: theme.text, fontSize: 12 }}>CKC Record</Text>
              </Pressable>
            </View>
          </View>
        </Pressable>
      </Modal>

      {/* Three-dot Conversation Options Menu */}
      <Modal visible={showMenuSheet} transparent animationType="fade" onRequestClose={() => setShowMenuSheet(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setShowMenuSheet(false)}>
          <View style={[styles.sheetCard, { backgroundColor: theme.surface, paddingBottom: Math.max(16, insets.bottom) }]}>
            <Pressable
              style={styles.sheetRow}
              onPress={() => {
                setShowMenuSheet(false);
                router.push(`/chat/info?id=${encodeURIComponent(convId)}` as never);
              }}
            >
              <Ionicons name="information-circle-outline" size={20} color={theme.text} />
              <Text style={[styles.sheetTxt, { color: theme.text }]}>
                {activeConv?.type === 'dm' ? 'Contact Info' : 'Group Info'}
              </Text>
            </Pressable>
            <Pressable
              style={styles.sheetRow}
              onPress={() => {
                setShowMenuSheet(false);
                setShowThreadSearch(true);
              }}
            >
              <Ionicons name="search-outline" size={20} color={theme.text} />
              <Text style={[styles.sheetTxt, { color: theme.text }]}>Search Messages</Text>
            </Pressable>
            <Pressable
              style={styles.sheetRow}
              onPress={async () => {
                setShowMenuSheet(false);
                if (!activeConv) return;
                await ckcApi.updateConnectV2ConversationPrefs(convId, { isMuted: !activeConv.isMuted });
                await queryClient.invalidateQueries({ queryKey: ['ckc-connect-v2-bootstrap'] });
              }}
            >
              <Ionicons name={activeConv?.isMuted ? 'volume-high-outline' : 'volume-mute-outline'} size={20} color={theme.text} />
              <Text style={[styles.sheetTxt, { color: theme.text }]}>
                {activeConv?.isMuted ? 'Unmute Notifications' : 'Mute Notifications'}
              </Text>
            </Pressable>
            <Pressable
              style={styles.sheetRow}
              onPress={async () => {
                setShowMenuSheet(false);
                if (!activeConv) return;
                await ckcApi.updateConnectV2ConversationPrefs(convId, { isPinned: !activeConv.isPinned });
                await queryClient.invalidateQueries({ queryKey: ['ckc-connect-v2-bootstrap'] });
              }}
            >
              <Ionicons name="pin-outline" size={20} color={theme.text} />
              <Text style={[styles.sheetTxt, { color: theme.text }]}>
                {activeConv?.isPinned ? 'Unpin Chat' : 'Pin Chat'}
              </Text>
            </Pressable>
            <Pressable
              style={styles.sheetRow}
              onPress={async () => {
                setShowMenuSheet(false);
                if (!activeConv) return;
                await ckcApi.updateConnectV2ConversationPrefs(convId, { isArchived: !activeConv.isArchived });
                await queryClient.invalidateQueries({ queryKey: ['ckc-connect-v2-bootstrap'] });
                router.back();
              }}
            >
              <Ionicons name="archive-outline" size={20} color={theme.text} />
              <Text style={[styles.sheetTxt, { color: theme.text }]}>
                {activeConv?.isArchived ? 'Unarchive Chat' : 'Archive Chat'}
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {/* Message Long-Press Action Sheet */}
      <Modal visible={Boolean(selectedMsg)} transparent animationType="fade" onRequestClose={() => setSelectedMsg(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setSelectedMsg(null)}>
          <View style={[styles.sheetCard, { backgroundColor: theme.surface, paddingBottom: Math.max(16, insets.bottom) }]}>
            <View style={styles.emojiBar}>
              {['👍', '❤️', '😂', '♟️', '🏆', '🙏'].map((em) => (
                <Pressable
                  key={em}
                  onPress={async () => {
                    await ckcApi.patchConnectV2Message(String(selectedMsg!.id), { action: 'react', emoji: em });
                    setSelectedMsg(null);
                    await refetchMsgs();
                  }}
                >
                  <Text style={{ fontSize: 24 }}>{em}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable
              style={styles.sheetRow}
              onPress={() => {
                setReplyTo({
                  id: String(selectedMsg!.id),
                  senderName: String(selectedMsg!.senderName ?? ''),
                  bodyText: String(selectedMsg!.bodyText ?? ''),
                });
                setSelectedMsg(null);
              }}
            >
              <Ionicons name="arrow-undo-outline" size={20} color={theme.text} />
              <Text style={[styles.sheetTxt, { color: theme.text }]}>Reply</Text>
            </Pressable>
            <Pressable
              style={styles.sheetRow}
              onPress={async () => {
                const txt = String(selectedMsg?.bodyText ?? '');
                setSelectedMsg(null);
                if (txt) await Share.share({ message: txt }).catch(() => undefined);
              }}
            >
              <Ionicons name="share-outline" size={20} color={theme.text} />
              <Text style={[styles.sheetTxt, { color: theme.text }]}>Copy / Share</Text>
            </Pressable>
            <Pressable
              style={styles.sheetRow}
              onPress={() => {
                setForwardingMsg(selectedMsg);
                setSelectedMsg(null);
              }}
            >
              <Ionicons name="arrow-redo-outline" size={20} color={theme.text} />
              <Text style={[styles.sheetTxt, { color: theme.text }]}>Forward</Text>
            </Pressable>
            {selectedMsg?.senderUserId === user?.id && !selectedMsg?.isDeleted && (
              <Pressable
                style={styles.sheetRow}
                onPress={() => {
                  setEditingMsg({ id: String(selectedMsg!.id), bodyText: String(selectedMsg!.bodyText ?? '') });
                  setDraftText(String(selectedMsg!.bodyText ?? ''));
                  setSelectedMsg(null);
                }}
              >
                <Ionicons name="create-outline" size={20} color={theme.text} />
                <Text style={[styles.sheetTxt, { color: theme.text }]}>Edit</Text>
              </Pressable>
            )}
            <Pressable
              style={styles.sheetRow}
              onPress={async () => {
                await ckcApi.patchConnectV2Message(String(selectedMsg!.id), { action: 'pin' });
                setSelectedMsg(null);
                await refetchMsgs();
              }}
            >
              <Ionicons name="pin-outline" size={20} color={theme.text} />
              <Text style={[styles.sheetTxt, { color: theme.text }]}>Pin / Unpin</Text>
            </Pressable>
            <Pressable
              style={styles.sheetRow}
              onPress={async () => {
                await ckcApi.patchConnectV2Message(String(selectedMsg!.id), { action: 'delete_for_me' });
                setSelectedMsg(null);
                await refetchMsgs();
              }}
            >
              <Ionicons name="trash-outline" size={20} color={CKC_CHAT.danger} />
              <Text style={[styles.sheetTxt, { color: CKC_CHAT.danger }]}>Delete for Me</Text>
            </Pressable>
            {selectedMsg?.senderUserId === user?.id && (
              <Pressable
                style={styles.sheetRow}
                onPress={async () => {
                  await ckcApi.patchConnectV2Message(String(selectedMsg!.id), { action: 'delete_for_everyone' });
                  setSelectedMsg(null);
                  await refetchMsgs();
                }}
              >
                <Ionicons name="trash-bin-outline" size={20} color={CKC_CHAT.danger} />
                <Text style={[styles.sheetTxt, { color: CKC_CHAT.danger }]}>Delete for Everyone</Text>
              </Pressable>
            )}
          </View>
        </Pressable>
      </Modal>

      {/* Forward Message Modal */}
      <Modal visible={Boolean(forwardingMsg)} transparent animationType="slide" onRequestClose={() => setForwardingMsg(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.sheetCard, { backgroundColor: theme.surface, maxHeight: '70%' }]}>
            <Text style={[styles.sheetTitle, { color: theme.text }]}>Forward To</Text>
            <ScrollView>
              {(boot?.conversations ?? []).map((c) => (
                <Pressable
                  key={c.id}
                  style={styles.sheetRow}
                  onPress={async () => {
                    await ckcApi.sendConnectV2Message(c.id, {
                      clientMsgId: `fwd_${Date.now()}`,
                      messageType: 'text',
                      bodyText: String(forwardingMsg?.bodyText ?? ''),
                      forwardedFromId: String(forwardingMsg?.id ?? ''),
                    });
                    setForwardingMsg(null);
                    await refetchMsgs();
                  }}
                >
                  <Ionicons name="chatbubble-outline" size={18} color={CKC_CHAT.gold} />
                  <Text style={[styles.sheetTxt, { color: theme.text }]}>{c.title}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <Pressable onPress={() => setForwardingMsg(null)} style={{ paddingVertical: 10, alignItems: 'center' }}>
              <Text style={{ color: CKC_CHAT.gold, fontWeight: '700' }}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* CKC Record Picker Modal */}
      <Modal visible={showRecordsModal} transparent animationType="slide" onRequestClose={() => setShowRecordsModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.sheetCard, { backgroundColor: theme.surface, maxHeight: '75%' }]}>
            <Text style={[styles.sheetTitle, { color: theme.text }]}>Share CKC Record</Text>
            <TextInput
              value={recordSearch}
              onChangeText={setRecordSearch}
              placeholder="Search tournament or player..."
              placeholderTextColor={theme.muted}
              style={[styles.modalInput, { color: theme.text, backgroundColor: theme.surfaceAlt }]}
            />
            <ScrollView>
              {(recordsData?.records ?? []).map((rec) => (
                <Pressable
                  key={`${rec.recordType}_${rec.recordId}`}
                  style={styles.sheetRow}
                  onPress={async () => {
                    await ckcApi.sendConnectV2Message(convId, {
                      clientMsgId: `rec_${Date.now()}`,
                      messageType: 'record_ref',
                      bodyText: `Shared ${rec.recordType}: ${rec.title}`,
                      recordRef: rec,
                    });
                    setShowRecordsModal(false);
                    await refetchMsgs();
                  }}
                >
                  <Ionicons name="trophy-outline" size={18} color={CKC_CHAT.gold} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>{rec.title}</Text>
                    <Text style={{ color: theme.muted, fontSize: 11 }}>{rec.subtitle}</Text>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
            <Pressable onPress={() => setShowRecordsModal(false)} style={{ paddingVertical: 10, alignItems: 'center' }}>
              <Text style={{ color: CKC_CHAT.gold, fontWeight: '700' }}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Media Viewers */}
      <Modal visible={Boolean(viewerImageUrl)} transparent onRequestClose={() => setViewerImageUrl(null)}>
        <View style={styles.fullViewer}>
          <Pressable onPress={() => setViewerImageUrl(null)} style={styles.closeViewer}>
            <Ionicons name="close" size={26} color={CKC_CHAT.white} />
          </Pressable>
          {viewerImageUrl && <Image source={{ uri: viewerImageUrl }} style={{ width: '100%', height: '80%' }} resizeMode="contain" />}
        </View>
      </Modal>

      <Modal visible={Boolean(viewerVideoUrl)} transparent onRequestClose={() => setViewerVideoUrl(null)}>
        <View style={styles.fullViewer}>
          <Pressable onPress={() => setViewerVideoUrl(null)} style={styles.closeViewer}>
            <Ionicons name="close" size={26} color={CKC_CHAT.white} />
          </Pressable>
          {viewerVideoUrl && <VideoView player={videoPlayer} style={{ width: '100%', height: 320 }} nativeControls />}
        </View>
      </Modal>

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
    </KeyboardAvoidingView>
  );
}

function renderDeliveryTick(status: string) {
  if (status === 'sending') return <Ionicons name="time-outline" size={12} color="rgba(255,255,255,0.75)" />;
  if (status === 'failed') return <Ionicons name="alert-circle" size={13} color="#FCA5A5" />;
  if (status === 'sent') return <Ionicons name="checkmark" size={13} color="rgba(255,255,255,0.75)" />;
  if (status === 'delivered') return <Ionicons name="checkmark-done" size={13} color="rgba(255,255,255,0.85)" />;
  if (status === 'read') return <Ionicons name="checkmark-done" size={13} color={CKC_CHAT.blueTick} />;
  return null;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 4,
  },
  backBtn: { width: 34, height: 38, alignItems: 'center', justifyContent: 'center' },
  headerProfile: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9 },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: CKC_CHAT.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: CKC_CHAT.ivory, fontSize: 13, fontWeight: '700' },
  onlineDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: CKC_CHAT.success,
    borderWidth: 2,
    borderColor: CKC_CHAT.white,
  },
  title: { fontSize: 15, fontWeight: '700' },
  sub: { fontSize: 11 },
  iconBtn: { width: 34, height: 36, alignItems: 'center', justifyContent: 'center' },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderBottomWidth: 1,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13, paddingVertical: 2 },
  pinnedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderBottomWidth: 1,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  emptyTitle: { fontSize: 15, fontWeight: '700', marginTop: 10 },
  emptySub: { fontSize: 12, textAlign: 'center', marginTop: 4 },
  datePillWrap: { alignItems: 'center', marginVertical: 6 },
  datePill: { fontSize: 11, fontWeight: '600', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10 },
  bubble: {
    maxWidth: '80%',
    borderRadius: 14,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  senderTag: { color: CKC_CHAT.gold, fontSize: 11, fontWeight: '700', marginBottom: 2 },
  quoteBox: {
    borderLeftWidth: 3,
    borderLeftColor: CKC_CHAT.gold,
    backgroundColor: 'rgba(0,0,0,0.18)',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginBottom: 4,
  },
  quoteAuthor: { color: CKC_CHAT.gold, fontSize: 10, fontWeight: '700' },
  quoteBody: { color: 'rgba(255,255,255,0.8)', fontSize: 11 },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    flexWrap: 'wrap',
    gap: 8,
  },
  msgText: { fontSize: 14, lineHeight: 19, flexShrink: 1 },
  msgMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  timeTxt: { fontSize: 10 },
  editedTxt: { color: 'rgba(255,255,255,0.65)', fontSize: 10, fontStyle: 'italic' },
  msgImage: { width: 220, height: 165, borderRadius: 10, marginBottom: 5 },
  docBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(0,0,0,0.18)',
    borderRadius: 8,
    padding: 8,
    marginBottom: 4,
  },
  voiceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 190, marginBottom: 4 },
  playCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: CKC_CHAT.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waveBar: { height: 3, borderRadius: 2, backgroundColor: 'rgba(200,164,93,0.45)', marginTop: 4 },
  speedPill: { backgroundColor: CKC_CHAT.goldSoft, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 8 },
  speedText: { color: CKC_CHAT.gold, fontSize: 10, fontWeight: '700' },
  recordCard: {
    backgroundColor: 'rgba(200,164,93,0.14)',
    borderLeftWidth: 3,
    borderLeftColor: CKC_CHAT.gold,
    borderRadius: 6,
    padding: 8,
    marginBottom: 4,
  },
  recordTag: { color: CKC_CHAT.gold, fontSize: 10, fontWeight: '800' },
  recordTitle: { color: CKC_CHAT.white, fontSize: 13, fontWeight: '700' },
  recordSub: { color: 'rgba(255,255,255,0.8)', fontSize: 11 },
  reactRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 },
  reactChip: {
    backgroundColor: 'rgba(0,0,0,0.25)',
    color: CKC_CHAT.white,
    fontSize: 11,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  scrollBottomBtn: {
    position: 'absolute',
    right: 14,
    bottom: 14,
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderTopWidth: 1,
    gap: 8,
  },
  emojiTray: { maxHeight: 46, borderTopWidth: 1 },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 8,
    paddingTop: 7,
    borderTopWidth: 1,
    gap: 4,
  },
  compBtn: { width: 34, height: 38, alignItems: 'center', justifyContent: 'center' },
  compInput: {
    flex: 1,
    minHeight: 38,
    maxHeight: 110,
    borderRadius: 19,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 14,
  },
  sendCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: CKC_CHAT.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordingBar: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: CKC_CHAT.danger },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheetCard: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, gap: 6 },
  sheetTitle: { fontSize: 16, fontWeight: '800', marginBottom: 8 },
  attachGrid: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 10 },
  attachTile: { alignItems: 'center', gap: 6 },
  attachIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  sheetTxt: { fontSize: 14, fontWeight: '600' },
  emojiBar: { flexDirection: 'row', justifyContent: 'space-around', paddingBottom: 10 },
  modalInput: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13, marginBottom: 8 },
  fullViewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', justifyContent: 'center', alignItems: 'center' },
  closeViewer: { position: 'absolute', top: 48, right: 20, zIndex: 10, padding: 8 },
});
