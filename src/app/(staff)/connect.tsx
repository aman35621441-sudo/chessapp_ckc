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
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { TeamConnectCallModal, type ActiveCallSession } from '@/components/TeamConnectCallModal';
import { ApiError, ckcApi, getStoredAuthToken, resolveApiBaseUrl } from '@/services/apiClient';
import { useAuthStore } from '@/state/authStore';
import { getInitials } from '@/utils/format';

// Official CKC Brand Palette
const CKC = {
  ivory: '#F5EFE3',
  gold: '#C8A45D',
  goldSoft: 'rgba(200, 164, 93, 0.16)',
  black: '#171717',
  burgundy: '#722F37',
  burgundySoft: 'rgba(114, 47, 55, 0.14)',
  white: '#FFFFFF',
  surfaceLight: '#FAF7F0',
  surfaceDark: '#1E1D1B',
  bgDark: '#121110',
  borderLight: 'rgba(23, 23, 23, 0.10)',
  borderDark: 'rgba(200, 164, 93, 0.22)',
  mutedLight: '#6B655B',
  mutedDark: '#A8A095',
  blueTick: '#2563EB',
  danger: '#DC2626',
  success: '#16A34A',
};

type ConnectTab = 'chats' | 'calls' | 'groups' | 'directory';
type ChatFilter = 'all' | 'unread' | 'pinned' | 'archived';
type CallFilter = 'all' | 'missed' | 'incoming' | 'outgoing' | 'audio' | 'video';

interface LocalQueuedMsg {
  clientMsgId: string;
  conversationId: string;
  bodyText: string;
  replyToId?: string | null;
  status: 'sending' | 'failed';
  createdAt: string;
}

const RINGTONE_OPTIONS = [
  { id: 'ckc_royal_chime', label: 'CKC Royal Chime (Default)' },
  { id: 'ckc_grand_fanfare', label: 'Grandmaster Fanfare' },
  { id: 'ckc_ivory_pulse', label: 'Ivory Pulse' },
  { id: 'ckc_classic_bell', label: 'Classic Arbiter Bell' },
];

function formatShortTime(iso: string) {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function formatDateLabel(iso: string) {
  try {
    const d = new Date(iso);
    const today = new Date();
    if (d.toDateString() === today.toDateString()) return 'Today';
    const yest = new Date(Date.now() - 86400000);
    if (d.toDateString() === yest.toDateString()) return 'Yesterday';
    return d.toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return '';
  }
}

function formatLastSeen(iso: string | null) {
  if (!iso) return 'Offline';
  const diffMin = Math.floor((Date.now() - Date.parse(iso)) / 60000);
  if (diffMin < 1) return 'Last seen just now';
  if (diffMin < 60) return `Last seen ${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Last seen ${diffHr}h ago`;
  return `Last seen ${formatDateLabel(iso)}`;
}

export default function CkcConnectScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  useEffect(() => {
    getStoredAuthToken().then((t) => setAccessToken(t)).catch(() => undefined);
  }, []);

  const [darkMode, setDarkMode] = useState(true);
  const [activeTab, setActiveTab] = useState<ConnectTab>('chats');
  const [chatFilter, setChatFilter] = useState<ChatFilter>('all');
  const [callFilter, setCallFilter] = useState<CallFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');

  // Active thread state
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [threadSearch, setThreadSearch] = useState('');
  const [showThreadSearch, setShowThreadSearch] = useState(false);
  const [draftText, setDraftText] = useState('');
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

  // Modals
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [newGroupDept, setNewGroupDept] = useState('Operations');
  const [newGroupAdminOnly, setNewGroupAdminOnly] = useState(false);
  const [newGroupMembers, setNewGroupMembers] = useState<string[]>([]);
  const [showRecordsModal, setShowRecordsModal] = useState(false);
  const [recordSearch, setRecordSearch] = useState('');
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  // Voice Note Recorder & Player
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [playingUri, setPlayingUri] = useState<string | null>(null);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 1.5 | 2>(1);
  const player = useAudioPlayer(playingUri ? { uri: playingUri } : null);

  // Calling state
  const [activeCall, setActiveCall] = useState<ActiveCallSession | null>(null);

  const theme = useMemo(
    () => ({
      bg: darkMode ? CKC.bgDark : CKC.ivory,
      surface: darkMode ? CKC.surfaceDark : CKC.white,
      surfaceAlt: darkMode ? '#272522' : CKC.surfaceLight,
      text: darkMode ? CKC.ivory : CKC.black,
      muted: darkMode ? CKC.mutedDark : CKC.mutedLight,
      border: darkMode ? CKC.borderDark : CKC.borderLight,
      bubbleMe: CKC.burgundy,
      bubbleOther: darkMode ? '#24221F' : CKC.white,
    }),
    [darkMode],
  );

  // Bootstrap Query (polls faster when a call is active or ringing)
  const {
    data: boot,
    isLoading: bootLoading,
    refetch: refetchBoot,
  } = useQuery({
    queryKey: ['ckc-connect-v2-boot'],
    queryFn: () => ckcApi.getConnectV2Bootstrap(),
    refetchInterval: activeCall ? 3000 : 8000,
  });

  // Active conversation messages
  const {
    data: msgData,
    isLoading: msgsLoading,
    refetch: refetchMsgs,
  } = useQuery({
    queryKey: ['ckc-connect-v2-msgs', activeConvId],
    queryFn: () => ckcApi.getConnectV2Messages(activeConvId!),
    enabled: Boolean(activeConvId),
    refetchInterval: activeConvId ? 4000 : false,
  });

  // CKC Records search
  const { data: recordsData } = useQuery({
    queryKey: ['ckc-connect-v2-records', recordSearch],
    queryFn: () => ckcApi.searchConnectV2Records(recordSearch),
    enabled: showRecordsModal,
  });

  // Recording timer
  useEffect(() => {
    if (!isRecording) return;
    const t = setInterval(() => setRecordingSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [isRecording]);

  // Incoming call detection (derived without setState in effect)
  const [dismissedCallIds, setDismissedCallIds] = useState<string[]>([]);
  const incomingCall: ActiveCallSession | null = useMemo(() => {
    const incoming = (boot?.activeCalls ?? []).find(
      (c) =>
        c.caller_user_id !== user?.id &&
        ['initiated', 'ringing'].includes(c.status) &&
        !dismissedCallIds.includes(c.id),
    );
    if (!incoming) return null;
    return {
      id: incoming.id,
      roomName: incoming.id,
      callType: incoming.call_type,
      startedByName: incoming.caller_name,
      startedByUserId: incoming.caller_user_id,
      isIncoming: true,
      status: 'ringing',
      participants: (incoming.participants_json ?? []).map((p) => ({
        userId: p.userId,
        name: p.name,
        role: p.role,
      })),
      startedAt: incoming.started_at,
    };
  }, [boot?.activeCalls, user?.id, dismissedCallIds]);

  const effectiveCall = activeCall ?? incomingCall;
  const incomingCallId = incomingCall?.id ?? null;

  useEffect(() => {
    if (!incomingCallId) return;
    ckcApi.signalConnectV2Call(incomingCallId, { signalType: 'ringing_ack' }).catch(() => undefined);
  }, [incomingCallId]);

  // Mark active conversation read when messages load
  useEffect(() => {
    if (!activeConvId || !msgData?.messages?.length) return;
    ckcApi.markConnectV2Read(activeConvId).catch(() => undefined);
  }, [activeConvId, msgData?.messages?.length]);

  const activeConv = useMemo(
    () => boot?.conversations.find((c) => c.id === activeConvId) ?? null,
    [boot?.conversations, activeConvId],
  );

  const departments = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const d of boot?.directory ?? []) {
      if (d.department) set.add(d.department);
    }
    return Array.from(set);
  }, [boot?.directory]);

  const filteredConversations = useMemo(() => {
    const list = boot?.conversations ?? [];
    const q = searchQuery.trim().toLowerCase();
    return list
      .filter((c) => {
        if (chatFilter === 'archived') return c.isArchived;
        if (c.isArchived) return false;
        if (chatFilter === 'unread') return c.unreadCount > 0;
        if (chatFilter === 'pinned') return c.isPinned;
        return true;
      })
      .filter((c) => {
        if (!q) return true;
        return (
          c.title.toLowerCase().includes(q) ||
          (c.lastMessage?.bodyText ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return Date.parse(b.lastMessageAt) - Date.parse(a.lastMessageAt);
      });
  }, [boot?.conversations, chatFilter, searchQuery]);

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (boot?.conversations ?? []).filter(
      (c) =>
        (c.type === 'group' || c.type === 'announcement') &&
        (!q || c.title.toLowerCase().includes(q) || (c.department ?? '').toLowerCase().includes(q)),
    );
  }, [boot?.conversations, searchQuery]);

  const filteredDirectory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (boot?.directory ?? []).filter((d) => {
      if (d.id === user?.id) return false;
      if (deptFilter !== 'All' && d.department !== deptFilter) return false;
      if (!q) return true;
      return (
        d.fullName.toLowerCase().includes(q) ||
        d.staffId.toLowerCase().includes(q) ||
        d.department.toLowerCase().includes(q) ||
        d.designation.toLowerCase().includes(q)
      );
    });
  }, [boot?.directory, deptFilter, searchQuery, user?.id]);

  const filteredCalls = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (boot?.callHistory ?? []).filter((c) => {
      if (callFilter === 'missed' && c.status !== 'missed') return false;
      if (callFilter === 'incoming' && c.direction !== 'incoming') return false;
      if (callFilter === 'outgoing' && c.direction !== 'outgoing') return false;
      if (callFilter === 'audio' && c.call_type !== 'audio') return false;
      if (callFilter === 'video' && c.call_type !== 'video') return false;
      if (!q) return true;
      return c.peer_name.toLowerCase().includes(q);
    });
  }, [boot?.callHistory, callFilter, searchQuery]);

  const handleOpenDm = async (peerUserId: string) => {
    try {
      const res = await ckcApi.openConnectDm(peerUserId);
      await refetchBoot();
      setActiveConvId(res.conversation.id);
      setActiveTab('chats');
    } catch (err) {
      Alert.alert('Unable to Open Chat', err instanceof ApiError ? err.message : 'Try again.');
    }
  };

  const handleStartDirectCall = async (
    calleeUserIds: string[],
    callType: 'audio' | 'video',
    conversationId?: string,
    label?: string,
  ) => {
    try {
      const res = await ckcApi.initiateConnectV2Call({
        conversationId,
        calleeUserIds,
        callType,
        isGroup: calleeUserIds.length > 1,
      });
      const c = res.call as Record<string, unknown>;
      setActiveCall({
        id: String(c.id),
        roomName: String(c.id),
        callType,
        startedByName: label || user?.fullName || 'CKC Staff',
        startedByUserId: user?.id,
        isIncoming: false,
        status: 'initiated',
        participants: Array.isArray(c.participants_json)
          ? (c.participants_json as { userId: string; name: string; role: string }[])
          : [],
        startedAt: String(c.started_at ?? new Date().toISOString()),
      });
      void refetchBoot();
    } catch (err) {
      Alert.alert('Call Failed', err instanceof ApiError ? err.message : 'Unable to start call.');
    }
  };

  const handleSendText = async () => {
    if (!activeConvId) return;
    const text = draftText.trim();
    if (!text) return;

    if (editingMsg) {
      try {
        await ckcApi.patchConnectV2Message(editingMsg.id, { action: 'edit', bodyText: text });
        setEditingMsg(null);
        setDraftText('');
        await refetchMsgs();
      } catch (err) {
        Alert.alert('Edit Failed', err instanceof ApiError ? err.message : 'Could not edit.');
      }
      return;
    }

    const clientMsgId = `cli_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const qItem: LocalQueuedMsg = {
      clientMsgId,
      conversationId: activeConvId,
      bodyText: text,
      replyToId: replyTo?.id ?? null,
      status: 'sending',
      createdAt: new Date().toISOString(),
    };
    setQueuedMsgs((prev) => [...prev, qItem]);
    setDraftText('');
    const replyRef = replyTo?.id ?? null;
    setReplyTo(null);
    ckcApi.updateConnectV2ConversationPrefs(activeConvId, { draftText: '' }).catch(() => undefined);

    try {
      await ckcApi.sendConnectV2Message(activeConvId, {
        clientMsgId,
        bodyText: text,
        replyToId: replyRef,
      });
      setQueuedMsgs((prev) => prev.filter((m) => m.clientMsgId !== clientMsgId));
      await Promise.all([refetchMsgs(), refetchBoot()]);
    } catch {
      setQueuedMsgs((prev) =>
        prev.map((m) => (m.clientMsgId === clientMsgId ? { ...m, status: 'failed' } : m)),
      );
    }
  };

  const handleRetryQueued = async (item: LocalQueuedMsg) => {
    setQueuedMsgs((prev) =>
      prev.map((m) => (m.clientMsgId === item.clientMsgId ? { ...m, status: 'sending' } : m)),
    );
    try {
      await ckcApi.sendConnectV2Message(item.conversationId, {
        clientMsgId: item.clientMsgId,
        bodyText: item.bodyText,
        replyToId: item.replyToId,
      });
      setQueuedMsgs((prev) => prev.filter((m) => m.clientMsgId !== item.clientMsgId));
      await Promise.all([refetchMsgs(), refetchBoot()]);
    } catch {
      setQueuedMsgs((prev) =>
        prev.map((m) => (m.clientMsgId === item.clientMsgId ? { ...m, status: 'failed' } : m)),
      );
    }
  };

  const handlePickMedia = async (source: 'camera' | 'gallery') => {
    if (!activeConvId) return;
    try {
      const perm =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Required', 'Allow camera/media access to share photos & videos.');
        return;
      }
      const res =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({ base64: true, quality: 0.75 })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images', 'videos'],
              base64: true,
              quality: 0.75,
            });
      if (res.canceled || !res.assets[0]) return;
      const asset = res.assets[0];
      const isVideo = asset.type === 'video';
      let b64 = asset.base64 ?? '';
      if (!b64 && asset.uri) {
        b64 = await FileSystem.readAsStringAsync(asset.uri, {
          encoding: FileSystem.EncodingType.Base64,
        });
      }
      if (!b64) {
        Alert.alert('Upload Failed', 'Unable to read selected media.');
        return;
      }
      await ckcApi.sendConnectV2Message(activeConvId, {
        clientMsgId: `med_${Date.now()}`,
        messageType: isVideo ? 'video' : 'image',
        bodyText: draftText.trim(),
        attachments: [
          {
            kind: isVideo ? 'video' : 'image',
            fileName: asset.fileName ?? `ckc_${Date.now()}.${isVideo ? 'mp4' : 'jpg'}`,
            mimeType: asset.mimeType ?? (isVideo ? 'video/mp4' : 'image/jpeg'),
            dataBase64: b64,
          },
        ],
      });
      setDraftText('');
      await Promise.all([refetchMsgs(), refetchBoot()]);
    } catch (err) {
      Alert.alert('Media Upload Failed', err instanceof ApiError ? err.message : 'Upload failed.');
    }
  };

  const handlePickDocument = async () => {
    if (!activeConvId) return;
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: [
          'application/pdf',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.ms-powerpoint',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          'text/plain',
          'text/csv',
          'application/zip',
          'audio/*',
        ],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets[0]) return;
      const doc = res.assets[0];
      if ((doc.size ?? 0) > 15 * 1024 * 1024) {
        Alert.alert('File Too Large', 'Maximum document size is 15 MB.');
        return;
      }
      const b64 = await FileSystem.readAsStringAsync(doc.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      await ckcApi.sendConnectV2Message(activeConvId, {
        clientMsgId: `doc_${Date.now()}`,
        messageType: 'document',
        bodyText: draftText.trim() || doc.name,
        attachments: [
          {
            kind: 'document',
            fileName: doc.name,
            mimeType: doc.mimeType ?? 'application/octet-stream',
            dataBase64: b64,
          },
        ],
      });
      setDraftText('');
      await Promise.all([refetchMsgs(), refetchBoot()]);
    } catch (err) {
      Alert.alert('Document Upload Failed', err instanceof ApiError ? err.message : 'Could not send document.');
    }
  };

  const handleToggleVoiceRecord = async () => {
    if (!activeConvId) return;
    if (!isRecording) {
      try {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        recorder.record();
        setRecordingSec(0);
        setIsRecording(true);
      } catch {
        Alert.alert('Microphone Permission', 'Allow microphone access to record voice notes.');
      }
      return;
    }

    setIsRecording(false);
    try {
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri) return;
      const b64 = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      await ckcApi.sendConnectV2Message(activeConvId, {
        clientMsgId: `vn_${Date.now()}`,
        messageType: 'voice_note',
        bodyText: `Voice note (${Math.max(1, recordingSec)}s)`,
        attachments: [
          {
            kind: 'voice_note',
            fileName: `voice_${Date.now()}.m4a`,
            mimeType: 'audio/m4a',
            dataBase64: b64,
            durationSec: Math.max(1, recordingSec),
          },
        ],
      });
      await Promise.all([refetchMsgs(), refetchBoot()]);
    } catch (err) {
      Alert.alert('Voice Note Failed', err instanceof ApiError ? err.message : 'Could not send voice note.');
    }
  };

  const handlePlayVoiceNote = async (mediaPath: string) => {
    try {
      const fullUrl = `${resolveApiBaseUrl()}${mediaPath}`;
      const localPath = `${FileSystem.cacheDirectory}vn_${mediaPath.split('/').pop()}.m4a`;
      const info = await FileSystem.getInfoAsync(localPath);
      if (!info.exists) {
        await FileSystem.downloadAsync(fullUrl, localPath, {
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
        });
      }
      if (playingUri === localPath) {
        player.pause();
        setPlayingUri(null);
      } else {
        setPlayingUri(localPath);
        setTimeout(() => {
          try {
            player.setPlaybackRate?.(playbackSpeed);
            player.play();
          } catch {}
        }, 120);
      }
    } catch {
      Alert.alert('Audio Unavailable', 'Could not stream this voice note.');
    }
  };

  const handleDownloadAttachment = async (att: { id: string; fileName: string; mediaPath: string }) => {
    try {
      const fullUrl = `${resolveApiBaseUrl()}${att.mediaPath}`;
      const target = `${FileSystem.documentDirectory}${att.fileName}`;
      await FileSystem.downloadAsync(fullUrl, target, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
      });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(target);
      } else {
        Alert.alert('Downloaded', `Saved to ${att.fileName}`);
      }
    } catch {
      Alert.alert('Download Failed', 'Unable to download private attachment.');
    }
  };

  const handleCreateGroup = async () => {
    if (newGroupName.trim().length < 2) {
      Alert.alert('Group Name Required', 'Enter a group name (minimum 2 characters).');
      return;
    }
    try {
      const res = await ckcApi.createConnectGroup({
        title: newGroupName.trim(),
        description: newGroupDesc.trim(),
        department: newGroupDept,
        memberIds: newGroupMembers,
        adminOnlyPost: newGroupAdminOnly,
      });
      setShowCreateGroup(false);
      setNewGroupName('');
      setNewGroupDesc('');
      setNewGroupMembers([]);
      await refetchBoot();
      setActiveConvId(res.conversation.id);
      setActiveTab('chats');
    } catch (err) {
      Alert.alert('Create Group Failed', err instanceof ApiError ? err.message : 'Try again.');
    }
  };

  const threadMessages = useMemo(() => {
    const server = msgData?.messages ?? [];
    const local = queuedMsgs.filter((q) => q.conversationId === activeConvId);
    const combined = [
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
        deliveryStatus: q.status as 'sending' | 'failed',
        createdAt: q.createdAt,
        updatedAt: q.createdAt,
        localQueueItem: q,
      })),
    ];
    const tq = threadSearch.trim().toLowerCase();
    if (!tq) return combined;
    return combined.filter((m) => m.bodyText.toLowerCase().includes(tq));
  }, [msgData?.messages, queuedMsgs, activeConvId, user, threadSearch]);

  const pinnedBanner = useMemo(
    () => (msgData?.messages ?? []).find((m) => m.isPinned && !m.isDeleted) ?? null,
    [msgData?.messages],
  );

  // ---------------- RENDER: CONVERSATION THREAD ----------------
  if (activeConvId && activeConv) {
    const peerMember =
      activeConv.type === 'dm'
        ? boot?.directory.find((d) => d.id === activeConv.peerUserId)
        : null;
    const callTargetIds =
      activeConv.type === 'dm' && activeConv.peerUserId
        ? [activeConv.peerUserId]
        : activeConv.members.map((m) => m.userId).filter((id) => id !== user?.id);

    return (
      <KeyboardAvoidingView
        style={[styles.root, { backgroundColor: theme.bg, paddingTop: insets.top }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Thread Header */}
        <View style={[styles.threadHeader, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
          <Pressable
            onPress={() => {
              if (draftText.trim()) {
                ckcApi.updateConnectV2ConversationPrefs(activeConv.id, { draftText }).catch(() => undefined);
              }
              setActiveConvId(null);
              setReplyTo(null);
              setEditingMsg(null);
            }}
            style={styles.iconBtn}
          >
            <Ionicons name="arrow-back" size={22} color={theme.text} />
          </Pressable>

          <View style={styles.avatarCircle}>
            <Text style={styles.avatarText}>{getInitials(activeConv.title)}</Text>
            {peerMember?.isOnline && <View style={styles.onlineDot} />}
          </View>

          <View style={{ flex: 1 }}>
            <Text style={[styles.threadTitle, { color: theme.text }]} numberOfLines={1}>
              {activeConv.title}
            </Text>
            <Text style={[styles.threadSub, { color: theme.muted }]} numberOfLines={1}>
              {peerMember
                ? peerMember.isOnline
                  ? 'Online'
                  : formatLastSeen(peerMember.lastSeenAt)
                : `${activeConv.memberCount} members • ${activeConv.department ?? 'Team'}`}
            </Text>
          </View>

          <Pressable onPress={() => setShowThreadSearch((v) => !v)} style={styles.iconBtn}>
            <Ionicons name="search" size={19} color={theme.text} />
          </Pressable>
          {callTargetIds.length > 0 && (
            <>
              <Pressable
                onPress={() => handleStartDirectCall(callTargetIds, 'audio', activeConv.id, activeConv.title)}
                style={styles.iconBtn}
              >
                <Ionicons name="call" size={19} color={CKC.gold} />
              </Pressable>
              <Pressable
                onPress={() => handleStartDirectCall(callTargetIds, 'video', activeConv.id, activeConv.title)}
                style={styles.iconBtn}
              >
                <Ionicons name="videocam" size={20} color={CKC.gold} />
              </Pressable>
            </>
          )}
        </View>

        {showThreadSearch && (
          <View style={[styles.searchBarWrap, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
            <TextInput
              value={threadSearch}
              onChangeText={setThreadSearch}
              placeholder="Search messages in this chat..."
              placeholderTextColor={theme.muted}
              style={[styles.searchInput, { color: theme.text, backgroundColor: theme.surfaceAlt }]}
            />
          </View>
        )}

        {pinnedBanner && (
          <View style={[styles.pinnedBanner, { backgroundColor: CKC.goldSoft, borderBottomColor: theme.border }]}>
            <Ionicons name="pin" size={14} color={CKC.gold} />
            <Text style={[styles.pinnedText, { color: theme.text }]} numberOfLines={1}>
              {pinnedBanner.bodyText}
            </Text>
          </View>
        )}

        {msgsLoading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator color={CKC.gold} />
          </View>
        ) : (
          <FlatList
            data={threadMessages}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ padding: 14, paddingBottom: 24, gap: 8 }}
            ListEmptyComponent={
              <View style={styles.centerBox}>
                <Ionicons name="chatbubbles-outline" size={38} color={CKC.gold} />
                <Text style={[styles.emptyTitle, { color: theme.text }]}>No messages yet</Text>
                <Text style={[styles.emptySub, { color: theme.muted }]}>
                  Send a message, voice note, photo, or CKC record.
                </Text>
              </View>
            }
            renderItem={({ item, index }) => {
              const isMe = item.senderUserId === user?.id;
              const prev = index > 0 ? threadMessages[index - 1] : null;
              const showDate = !prev || formatDateLabel(prev.createdAt) !== formatDateLabel(item.createdAt);
              const queued = (item as { localQueueItem?: LocalQueuedMsg }).localQueueItem;

              return (
                <View>
                  {showDate && (
                    <View style={styles.datePillWrap}>
                      <Text style={[styles.datePill, { backgroundColor: theme.surfaceAlt, color: theme.muted }]}>
                        {formatDateLabel(item.createdAt)}
                      </Text>
                    </View>
                  )}

                  <Pressable
                    onLongPress={() => {
                      Haptics.selectionAsync().catch(() => undefined);
                      setSelectedMsg(item as unknown as Record<string, unknown>);
                    }}
                    onPress={() => {
                      if (queued?.status === 'failed') void handleRetryQueued(queued);
                    }}
                    style={[
                      styles.bubble,
                      isMe
                        ? { alignSelf: 'flex-end', backgroundColor: theme.bubbleMe }
                        : { alignSelf: 'flex-start', backgroundColor: theme.bubbleOther, borderColor: theme.border, borderWidth: 1 },
                    ]}
                  >
                    {!isMe && activeConv.type !== 'dm' && (
                      <Text style={styles.senderTag}>{item.senderName}</Text>
                    )}

                    {/* Attachments */}
                    {item.attachments.map((att) => {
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
                          <Pressable
                            key={att.id}
                            onPress={() => setViewerVideoUrl(uri)}
                            style={styles.docBox}
                          >
                            <Ionicons name="videocam" size={20} color={CKC.gold} />
                            <View style={{ flex: 1 }}>
                              <Text style={{ color: isMe ? CKC.white : theme.text, fontSize: 12, fontWeight: '600' }} numberOfLines={1}>
                                {att.fileName}
                              </Text>
                              <Text style={{ color: CKC.gold, fontSize: 10 }}>Tap to play video</Text>
                            </View>
                          </Pressable>
                        );
                      }
                      if (att.kind === 'voice_note') {
                        return (
                          <View key={att.id} style={styles.voiceRow}>
                            <Pressable onPress={() => void handlePlayVoiceNote(att.mediaPath)} style={styles.playCircle}>
                              <Ionicons name="play" size={16} color={CKC.black} />
                            </Pressable>
                            <View style={{ flex: 1 }}>
                              <Text style={{ color: isMe ? CKC.white : theme.text, fontSize: 12, fontWeight: '600' }}>
                                Voice Note • {att.durationSec ?? 1}s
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
                          <Ionicons name="document-text" size={20} color={CKC.gold} />
                          <View style={{ flex: 1 }}>
                            <Text style={{ color: isMe ? CKC.white : theme.text, fontSize: 12, fontWeight: '600' }} numberOfLines={1}>
                              {att.fileName}
                            </Text>
                            <Text style={{ color: CKC.gold, fontSize: 10 }}>
                              {Math.round(att.sizeBytes / 1024)} KB • Tap to download
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })}

                    {/* CKC Record Reference */}
                    {item.recordRef && (
                      <Pressable
                        onPress={() => router.push(item.recordRef!.targetRoute as never)}
                        style={styles.recordCard}
                      >
                        <Text style={styles.recordTag}>CKC RECORD • {item.recordRef.recordType.toUpperCase()}</Text>
                        <Text style={styles.recordTitle}>{item.recordRef.title}</Text>
                        <Text style={styles.recordSub}>{item.recordRef.subtitle}</Text>
                      </Pressable>
                    )}

                    {Boolean(item.bodyText) && (
                      <Text
                        style={[
                          styles.msgText,
                          { color: isMe ? CKC.white : theme.text, fontStyle: item.isDeleted ? 'italic' : 'normal' },
                        ]}
                      >
                        {item.bodyText}
                      </Text>
                    )}

                    {/* Reactions */}
                    {Object.keys(item.reactions ?? {}).length > 0 && (
                      <View style={styles.reactRow}>
                        {Object.entries(item.reactions).map(([emoji, users]) => (
                          <Text key={emoji} style={styles.reactChip}>
                            {emoji} {Array.isArray(users) ? users.length : 1}
                          </Text>
                        ))}
                      </View>
                    )}

                    {/* Meta + Real Delivery/Read Ticks */}
                    <View style={styles.msgMeta}>
                      {item.isStarred && <Ionicons name="star" size={11} color={CKC.gold} />}
                      {item.isEdited && <Text style={styles.editedTxt}>edited</Text>}
                      <Text style={[styles.timeTxt, { color: isMe ? 'rgba(255,255,255,0.75)' : theme.muted }]}>
                        {formatShortTime(item.createdAt)}
                      </Text>
                      {isMe && (
                        <>
                          {item.deliveryStatus === 'sending' && (
                            <Ionicons name="time-outline" size={13} color="rgba(255,255,255,0.75)" />
                          )}
                          {item.deliveryStatus === 'failed' && (
                            <Ionicons name="alert-circle" size={14} color="#FCA5A5" />
                          )}
                          {item.deliveryStatus === 'sent' && (
                            <Ionicons name="checkmark" size={14} color="rgba(255,255,255,0.75)" />
                          )}
                          {item.deliveryStatus === 'delivered' && (
                            <Ionicons name="checkmark-done" size={14} color="rgba(255,255,255,0.8)" />
                          )}
                          {item.deliveryStatus === 'read' && (
                            <Ionicons name="checkmark-done" size={14} color="#60A5FA" />
                          )}
                        </>
                      )}
                    </View>
                  </Pressable>
                </View>
              );
            }}
          />
        )}

        {/* Reply / Edit Banner */}
        {(replyTo || editingMsg) && (
          <View style={[styles.replyBar, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: CKC.gold, fontSize: 11, fontWeight: '700' }}>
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

        {/* Composer */}
        <View style={[styles.composer, { backgroundColor: theme.surface, borderTopColor: theme.border, paddingBottom: Math.max(10, insets.bottom) }]}>
          <Pressable onPress={() => void handlePickMedia('camera')} style={styles.compBtn}>
            <Ionicons name="camera-outline" size={21} color={CKC.gold} />
          </Pressable>
          <Pressable onPress={() => void handlePickMedia('gallery')} style={styles.compBtn}>
            <Ionicons name="image-outline" size={21} color={CKC.gold} />
          </Pressable>
          <Pressable onPress={() => void handlePickDocument()} style={styles.compBtn}>
            <Ionicons name="document-attach-outline" size={20} color={CKC.gold} />
          </Pressable>
          <Pressable onPress={() => setShowRecordsModal(true)} style={styles.compBtn}>
            <Ionicons name="folder-open-outline" size={20} color={CKC.gold} />
          </Pressable>

          <TextInput
            value={draftText}
            onChangeText={setDraftText}
            placeholder={isRecording ? `Recording voice note (${recordingSec}s)...` : 'Message CKC Connect...'}
            placeholderTextColor={theme.muted}
            editable={!isRecording}
            multiline
            style={[styles.compInput, { color: theme.text, backgroundColor: theme.surfaceAlt }]}
          />

          {draftText.trim() ? (
            <Pressable onPress={() => void handleSendText()} style={styles.sendCircle}>
              <Ionicons name="send" size={18} color={CKC.black} />
            </Pressable>
          ) : (
            <Pressable
              onPress={() => void handleToggleVoiceRecord()}
              style={[styles.sendCircle, isRecording && { backgroundColor: CKC.danger }]}
            >
              <Ionicons name={isRecording ? 'stop' : 'mic'} size={19} color={isRecording ? CKC.white : CKC.black} />
            </Pressable>
          )}
        </View>

        {/* Message Action Sheet */}
        <Modal visible={Boolean(selectedMsg)} transparent animationType="fade" onRequestClose={() => setSelectedMsg(null)}>
          <Pressable style={styles.modalBackdrop} onPress={() => setSelectedMsg(null)}>
            <View style={[styles.sheetCard, { backgroundColor: theme.surface }]}>
              <View style={styles.emojiBar}>
                {['👍', '❤️', '😂', '♟️', '🏆', '🙏'].map((em) => (
                  <Pressable
                    key={em}
                    onPress={async () => {
                      await ckcApi.patchConnectV2Message(String(selectedMsg!.id), { action: 'react', emoji: em });
                      setSelectedMsg(null);
                      await refetchMsgs();
                    }}
                    style={styles.emojiBtn}
                  >
                    <Text style={{ fontSize: 22 }}>{em}</Text>
                  </Pressable>
                ))}
              </View>
              {[
                {
                  label: 'Reply',
                  onPress: () => {
                    setReplyTo({
                      id: String(selectedMsg!.id),
                      senderName: String(selectedMsg!.senderName),
                      bodyText: String(selectedMsg!.bodyText),
                    });
                    setSelectedMsg(null);
                  },
                },
                {
                  label: 'Forward',
                  onPress: () => {
                    setForwardingMsg(selectedMsg);
                    setSelectedMsg(null);
                  },
                },
                {
                  label: 'Share / Copy Text',
                  onPress: async () => {
                    await Share.share({ message: String(selectedMsg!.bodyText ?? '') });
                    setSelectedMsg(null);
                  },
                },
                {
                  label: selectedMsg?.isStarred ? 'Unstar' : 'Star Message',
                  onPress: async () => {
                    await ckcApi.patchConnectV2Message(String(selectedMsg!.id), { action: 'star' });
                    setSelectedMsg(null);
                    await refetchMsgs();
                  },
                },
                {
                  label: selectedMsg?.isPinned ? 'Unpin' : 'Pin Message',
                  onPress: async () => {
                    await ckcApi.patchConnectV2Message(String(selectedMsg!.id), { action: 'pin' });
                    setSelectedMsg(null);
                    await refetchMsgs();
                  },
                },
                ...(selectedMsg?.senderUserId === user?.id
                  ? [
                      {
                        label: 'Edit Message',
                        onPress: () => {
                          setEditingMsg({ id: String(selectedMsg!.id), bodyText: String(selectedMsg!.bodyText) });
                          setDraftText(String(selectedMsg!.bodyText));
                          setSelectedMsg(null);
                        },
                      },
                    ]
                  : []),
                {
                  label: 'Delete for Me',
                  onPress: async () => {
                    await ckcApi.patchConnectV2Message(String(selectedMsg!.id), { action: 'delete_for_me' });
                    setSelectedMsg(null);
                    await refetchMsgs();
                  },
                },
                ...(selectedMsg?.senderUserId === user?.id || user?.role === 'admin'
                  ? [
                      {
                        label: 'Delete for Everyone',
                        danger: true,
                        onPress: async () => {
                          await ckcApi.patchConnectV2Message(String(selectedMsg!.id), { action: 'delete_for_everyone' });
                          setSelectedMsg(null);
                          await refetchMsgs();
                        },
                      },
                    ]
                  : []),
              ].map((act) => (
                <Pressable key={act.label} onPress={act.onPress} style={styles.sheetRow}>
                  <Text style={{ color: act.danger ? CKC.danger : theme.text, fontSize: 14, fontWeight: '600' }}>
                    {act.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </Pressable>
        </Modal>

        {/* Forward Modal */}
        <Modal visible={Boolean(forwardingMsg)} transparent animationType="slide" onRequestClose={() => setForwardingMsg(null)}>
          <View style={styles.modalBackdrop}>
            <View style={[styles.sheetCard, { backgroundColor: theme.surface, maxHeight: '70%' }]}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>Forward to Conversation</Text>
              <ScrollView>
                {(boot?.conversations ?? []).map((c) => (
                  <Pressable
                    key={c.id}
                    onPress={async () => {
                      await ckcApi.sendConnectV2Message(c.id, {
                        clientMsgId: `fwd_${Date.now()}`,
                        bodyText: String(forwardingMsg?.bodyText ?? ''),
                        forwardedFromId: String(forwardingMsg?.id ?? ''),
                      });
                      setForwardingMsg(null);
                      await refetchBoot();
                    }}
                    style={[styles.sheetRow, { borderBottomColor: theme.border, borderBottomWidth: 1 }]}
                  >
                    <Text style={{ color: theme.text, fontWeight: '600' }}>{c.title}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <Pressable onPress={() => setForwardingMsg(null)} style={styles.closeModalBtn}>
                <Text style={{ color: CKC.gold, fontWeight: '700' }}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        </Modal>

        {/* CKC Records Picker */}
        <Modal visible={showRecordsModal} transparent animationType="slide" onRequestClose={() => setShowRecordsModal(false)}>
          <View style={styles.modalBackdrop}>
            <View style={[styles.sheetCard, { backgroundColor: theme.surface, maxHeight: '75%' }]}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>Share CKC Record</Text>
              <TextInput
                value={recordSearch}
                onChangeText={setRecordSearch}
                placeholder="Search players, registrations, tournaments..."
                placeholderTextColor={theme.muted}
                style={[styles.searchInput, { color: theme.text, backgroundColor: theme.surfaceAlt, marginBottom: 10 }]}
              />
              <ScrollView>
                {(recordsData?.records ?? []).map((rec) => (
                  <Pressable
                    key={`${rec.recordType}_${rec.recordId}`}
                    onPress={async () => {
                      await ckcApi.sendConnectV2Message(activeConvId, {
                        clientMsgId: `rec_${Date.now()}`,
                        messageType: 'record_share',
                        bodyText: `Shared CKC ${rec.recordType}: ${rec.title}`,
                        recordRef: rec,
                      });
                      setShowRecordsModal(false);
                      await Promise.all([refetchMsgs(), refetchBoot()]);
                    }}
                    style={[styles.sheetRow, { borderBottomColor: theme.border, borderBottomWidth: 1 }]}
                  >
                    <Text style={{ color: CKC.gold, fontSize: 10, fontWeight: '700' }}>{rec.recordType.toUpperCase()}</Text>
                    <Text style={{ color: theme.text, fontSize: 13, fontWeight: '700' }}>{rec.title}</Text>
                    <Text style={{ color: theme.muted, fontSize: 11 }}>{rec.subtitle}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <Pressable onPress={() => setShowRecordsModal(false)} style={styles.closeModalBtn}>
                <Text style={{ color: CKC.gold, fontWeight: '700' }}>Close</Text>
              </Pressable>
            </View>
          </View>
        </Modal>

        {/* Fullscreen Image Viewer */}
        <Modal visible={Boolean(viewerImageUrl)} transparent onRequestClose={() => setViewerImageUrl(null)}>
          <View style={{ flex: 1, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center' }}>
            <Pressable
              onPress={() => setViewerImageUrl(null)}
              style={{ position: 'absolute', top: insets.top + 12, right: 16, zIndex: 10, padding: 8 }}
            >
              <Ionicons name="close-circle" size={32} color={CKC.white} />
            </Pressable>
            {viewerImageUrl && (
              <Image source={{ uri: viewerImageUrl }} style={{ width: '100%', height: '80%' }} resizeMode="contain" />
            )}
          </View>
        </Modal>

        {/* Fullscreen Video Player */}
        <Modal visible={Boolean(viewerVideoUrl)} transparent onRequestClose={() => setViewerVideoUrl(null)}>
          <View style={{ flex: 1, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center' }}>
            <Pressable
              onPress={() => setViewerVideoUrl(null)}
              style={{ position: 'absolute', top: insets.top + 12, right: 16, zIndex: 10, padding: 8 }}
            >
              <Ionicons name="close-circle" size={32} color={CKC.white} />
            </Pressable>
            {viewerVideoUrl && (
              <VideoView player={videoPlayer} style={{ width: '100%', height: '70%' }} nativeControls />
            )}
          </View>
        </Modal>

        <TeamConnectCallModal
          visible={Boolean(effectiveCall)}
          call={effectiveCall}
          currentUserName={user?.fullName ?? 'CKC Staff'}
          onLeave={() => {
            if (incomingCall) setDismissedCallIds((prev) => [...prev, incomingCall.id]);
            setActiveCall(null);
          }}
          onEndForAll={async (callId) => {
            await ckcApi.signalConnectV2Call(callId, { signalType: 'state', status: 'ended' });
            if (incomingCall) setDismissedCallIds((prev) => [...prev, incomingCall.id]);
            setActiveCall(null);
            await refetchBoot();
          }}
          onDeclineWithMessage={async (c, reason) => {
            if (c.startedByUserId) {
              const dm = await ckcApi.openConnectDm(c.startedByUserId);
              await ckcApi.sendConnectV2Message(dm.conversation.id, {
                clientMsgId: `decl_${Date.now()}`,
                bodyText: reason,
              });
            }
          }}
        />
      </KeyboardAvoidingView>
    );
  }

  // ---------------- RENDER: 4-TAB HUB (CHATS / CALLS / GROUPS / DIRECTORY) ----------------
  return (
    <View style={[styles.root, { backgroundColor: theme.bg, paddingTop: insets.top }]}>
      {/* Brand Header */}
      <View style={[styles.hubHeader, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <View>
          <Text style={[styles.brandKicker, { color: CKC.gold }]}>CHESS KNIGHT CLUB</Text>
          <Text style={[styles.brandTitle, { color: theme.text }]}>CKC Connect</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Pressable onPress={() => setDarkMode((v) => !v)} style={styles.iconBtn}>
            <Ionicons name={darkMode ? 'sunny-outline' : 'moon-outline'} size={20} color={CKC.gold} />
          </Pressable>
          <Pressable onPress={() => setShowSettingsModal(true)} style={styles.iconBtn}>
            <Ionicons name="notifications-outline" size={20} color={theme.text} />
          </Pressable>
          {activeTab === 'groups' && (
            <Pressable onPress={() => setShowCreateGroup(true)} style={styles.goldPillBtn}>
              <Ionicons name="add" size={16} color={CKC.black} />
              <Text style={styles.goldPillText}>Group</Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* 4 Primary Tabs */}
      <View style={[styles.topTabs, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        {(
          [
            { id: 'chats', label: 'Chats', icon: 'chatbubbles' },
            { id: 'calls', label: 'Calls', icon: 'call' },
            { id: 'groups', label: 'Groups', icon: 'people-circle' },
            { id: 'directory', label: 'Directory', icon: 'id-card' },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setActiveTab(tab.id)}
              style={[
                styles.topTabItem,
                active && { borderBottomColor: CKC.gold, borderBottomWidth: 2.5 },
              ]}
            >
              <Ionicons name={tab.icon} size={15} color={active ? CKC.gold : theme.muted} />
              <Text style={[styles.topTabLabel, { color: active ? CKC.gold : theme.muted }]}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* Search Bar */}
      <View style={[styles.searchBarWrap, { backgroundColor: theme.bg }]}>
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder={`Search ${activeTab}...`}
          placeholderTextColor={theme.muted}
          style={[styles.searchInput, { color: theme.text, backgroundColor: theme.surface }]}
        />
      </View>

      {bootLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator color={CKC.gold} size="large" />
        </View>
      ) : (
        <>
          {/* TAB 1: CHATS */}
          {activeTab === 'chats' && (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterStrip} contentContainerStyle={{ gap: 8, paddingHorizontal: 14 }}>
                {(['all', 'unread', 'pinned', 'archived'] as const).map((f) => (
                  <Pressable
                    key={f}
                    onPress={() => setChatFilter(f)}
                    style={[
                      styles.filterPill,
                      { backgroundColor: chatFilter === f ? CKC.gold : theme.surface, borderColor: theme.border },
                    ]}
                  >
                    <Text style={{ color: chatFilter === f ? CKC.black : theme.text, fontSize: 12, fontWeight: '700', textTransform: 'capitalize' }}>
                      {f}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <FlatList
                data={filteredConversations}
                keyExtractor={(item) => item.id}
                contentContainerStyle={{ paddingBottom: 100 }}
                ListEmptyComponent={
                  <View style={styles.centerBox}>
                    <Text style={[styles.emptyTitle, { color: theme.text }]}>No conversations found</Text>
                    <Text style={[styles.emptySub, { color: theme.muted }]}>
                      Open the Directory tab to message any active staff member.
                    </Text>
                  </View>
                }
                renderItem={({ item }) => (
                  <Pressable
                    onPress={() => {
                      setActiveConvId(item.id);
                      setDraftText(item.draftText || '');
                    }}
                    onLongPress={() => {
                      Alert.alert(item.title, 'Conversation Options', [
                        {
                          text: item.isPinned ? 'Unpin Chat' : 'Pin Chat',
                          onPress: () => ckcApi.updateConnectV2ConversationPrefs(item.id, { isPinned: !item.isPinned }).then(() => refetchBoot()),
                        },
                        {
                          text: item.isMuted ? 'Unmute' : 'Mute',
                          onPress: () => ckcApi.updateConnectV2ConversationPrefs(item.id, { isMuted: !item.isMuted }).then(() => refetchBoot()),
                        },
                        {
                          text: item.isArchived ? 'Unarchive' : 'Archive',
                          onPress: () => ckcApi.updateConnectV2ConversationPrefs(item.id, { isArchived: !item.isArchived }).then(() => refetchBoot()),
                        },
                        { text: 'Cancel', style: 'cancel' },
                      ]);
                    }}
                    style={[styles.convRow, { borderBottomColor: theme.border, backgroundColor: theme.surface }]}
                  >
                    <View style={[styles.avatarCircle, item.isOfficial && { borderColor: CKC.gold, borderWidth: 1.5 }]}>
                      <Text style={styles.avatarText}>{getInitials(item.title)}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.rowBetween}>
                        <Text style={[styles.convTitle, { color: theme.text }]} numberOfLines={1}>
                          {item.title}
                        </Text>
                        <Text style={{ color: item.unreadCount > 0 ? CKC.gold : theme.muted, fontSize: 11 }}>
                          {formatShortTime(item.lastMessageAt)}
                        </Text>
                      </View>
                      <View style={styles.rowBetween}>
                        <Text style={{ color: theme.muted, fontSize: 12, flex: 1 }} numberOfLines={1}>
                          {item.draftText
                            ? `Draft: ${item.draftText}`
                            : item.lastMessage
                              ? `${item.lastMessage.senderName}: ${item.lastMessage.bodyText}`
                              : item.description || 'Tap to start messaging'}
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          {item.isPinned && <Ionicons name="pin" size={13} color={CKC.gold} />}
                          {item.isMuted && <Ionicons name="volume-mute" size={13} color={theme.muted} />}
                          {item.unreadCount > 0 && (
                            <View style={styles.unreadBadge}>
                              <Text style={styles.unreadText}>{item.unreadCount}</Text>
                            </View>
                          )}
                        </View>
                      </View>
                    </View>
                  </Pressable>
                )}
              />
            </>
          )}

          {/* TAB 2: CALLS */}
          {activeTab === 'calls' && (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterStrip} contentContainerStyle={{ gap: 8, paddingHorizontal: 14 }}>
                {(['all', 'missed', 'incoming', 'outgoing', 'audio', 'video'] as const).map((f) => (
                  <Pressable
                    key={f}
                    onPress={() => setCallFilter(f)}
                    style={[
                      styles.filterPill,
                      { backgroundColor: callFilter === f ? CKC.gold : theme.surface, borderColor: theme.border },
                    ]}
                  >
                    <Text style={{ color: callFilter === f ? CKC.black : theme.text, fontSize: 12, fontWeight: '700', textTransform: 'capitalize' }}>
                      {f}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <FlatList
                data={filteredCalls}
                keyExtractor={(item) => item.id}
                contentContainerStyle={{ paddingBottom: 100 }}
                ListEmptyComponent={
                  <View style={styles.centerBox}>
                    <Ionicons name="call-outline" size={36} color={CKC.gold} />
                    <Text style={[styles.emptyTitle, { color: theme.text }]}>No call history</Text>
                  </View>
                }
                renderItem={({ item }) => (
                  <View style={[styles.convRow, { borderBottomColor: theme.border, backgroundColor: theme.surface }]}>
                    <View style={styles.avatarCircle}>
                      <Text style={styles.avatarText}>{getInitials(item.peer_name)}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.convTitle, { color: item.status === 'missed' ? CKC.danger : theme.text }]}>
                        {item.peer_name}
                      </Text>
                      <Text style={{ color: theme.muted, fontSize: 11 }}>
                        {item.direction === 'incoming' ? '↙ Incoming' : '↗ Outgoing'} • {item.status} • {item.duration_sec}s • {formatShortTime(item.created_at)}
                      </Text>
                    </View>
                    {item.peer_user_id && (
                      <Pressable
                        onPress={() => handleStartDirectCall([item.peer_user_id!], item.call_type, item.conversation_id ?? undefined, item.peer_name)}
                        style={styles.iconBtn}
                      >
                        <Ionicons name={item.call_type === 'video' ? 'videocam' : 'call'} size={19} color={CKC.gold} />
                      </Pressable>
                    )}
                    <Pressable
                      onPress={() => ckcApi.deleteConnectV2CallHistory(item.id).then(() => refetchBoot())}
                      style={styles.iconBtn}
                    >
                      <Ionicons name="trash-outline" size={18} color={theme.muted} />
                    </Pressable>
                  </View>
                )}
              />
            </>
          )}

          {/* TAB 3: GROUPS */}
          {activeTab === 'groups' && (
            <FlatList
              data={filteredGroups}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{ paddingBottom: 100 }}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => setActiveConvId(item.id)}
                  style={[styles.convRow, { borderBottomColor: theme.border, backgroundColor: theme.surface }]}
                >
                  <View style={[styles.avatarCircle, { backgroundColor: CKC.burgundy }]}>
                    <Ionicons name={item.type === 'announcement' ? 'megaphone' : 'people'} size={18} color={CKC.gold} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.rowBetween}>
                      <Text style={[styles.convTitle, { color: theme.text }]}>{item.title}</Text>
                      {item.isOfficial && (
                        <Text style={{ color: CKC.gold, fontSize: 10, fontWeight: '700' }}>OFFICIAL</Text>
                      )}
                    </View>
                    <Text style={{ color: theme.muted, fontSize: 12 }} numberOfLines={1}>
                      {item.department ?? 'Team'} • {item.memberCount} members
                    </Text>
                  </View>
                </Pressable>
              )}
            />
          )}

          {/* TAB 4: STAFF DIRECTORY */}
          {activeTab === 'directory' && (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterStrip} contentContainerStyle={{ gap: 8, paddingHorizontal: 14 }}>
                {departments.map((dept) => (
                  <Pressable
                    key={dept}
                    onPress={() => setDeptFilter(dept)}
                    style={[
                      styles.filterPill,
                      { backgroundColor: deptFilter === dept ? CKC.gold : theme.surface, borderColor: theme.border },
                    ]}
                  >
                    <Text style={{ color: deptFilter === dept ? CKC.black : theme.text, fontSize: 12, fontWeight: '700' }}>
                      {dept}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <FlatList
                data={filteredDirectory}
                keyExtractor={(item) => item.id}
                contentContainerStyle={{ paddingBottom: 100 }}
                renderItem={({ item }) => (
                  <View style={[styles.convRow, { borderBottomColor: theme.border, backgroundColor: theme.surface }]}>
                    <View style={styles.avatarCircle}>
                      <Text style={styles.avatarText}>{getInitials(item.fullName)}</Text>
                      {item.isOnline && <View style={styles.onlineDot} />}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.convTitle, { color: theme.text }]}>{item.fullName}</Text>
                      <Text style={{ color: CKC.gold, fontSize: 11, fontWeight: '600' }}>
                        {item.designation} • {item.department}
                      </Text>
                      <Text style={{ color: theme.muted, fontSize: 11 }}>
                        {item.staffId} • {item.isOnline ? 'Online' : formatLastSeen(item.lastSeenAt)}
                      </Text>
                    </View>
                    <Pressable onPress={() => void handleOpenDm(item.id)} style={styles.iconBtn}>
                      <Ionicons name="chatbubble-ellipses" size={19} color={theme.text} />
                    </Pressable>
                    <Pressable onPress={() => void handleStartDirectCall([item.id], 'audio', undefined, item.fullName)} style={styles.iconBtn}>
                      <Ionicons name="call" size={19} color={CKC.gold} />
                    </Pressable>
                    <Pressable onPress={() => void handleStartDirectCall([item.id], 'video', undefined, item.fullName)} style={styles.iconBtn}>
                      <Ionicons name="videocam" size={20} color={CKC.gold} />
                    </Pressable>
                  </View>
                )}
              />
            </>
          )}
        </>
      )}

      {/* Create Group Modal */}
      <Modal visible={showCreateGroup} transparent animationType="slide" onRequestClose={() => setShowCreateGroup(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.sheetCard, { backgroundColor: theme.surface, maxHeight: '85%' }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Create Authorized Group</Text>
            <TextInput
              value={newGroupName}
              onChangeText={setNewGroupName}
              placeholder="Group name"
              placeholderTextColor={theme.muted}
              style={[styles.searchInput, { color: theme.text, backgroundColor: theme.surfaceAlt, marginBottom: 8 }]}
            />
            <TextInput
              value={newGroupDesc}
              onChangeText={setNewGroupDesc}
              placeholder="Description (optional)"
              placeholderTextColor={theme.muted}
              style={[styles.searchInput, { color: theme.text, backgroundColor: theme.surfaceAlt, marginBottom: 8 }]}
            />
            <TextInput
              value={newGroupDept}
              onChangeText={setNewGroupDept}
              placeholder="Department"
              placeholderTextColor={theme.muted}
              style={[styles.searchInput, { color: theme.text, backgroundColor: theme.surfaceAlt, marginBottom: 8 }]}
            />
            <View style={styles.switchRow}>
              <Text style={{ color: theme.text, fontSize: 13, fontWeight: '600' }}>Admin-Only Posting</Text>
              <Switch value={newGroupAdminOnly} onValueChange={setNewGroupAdminOnly} />
            </View>
            <ScrollView style={{ maxHeight: 200, marginVertical: 8 }}>
              {(boot?.directory ?? [])
                .filter((d) => d.id !== user?.id)
                .map((d) => {
                  const selected = newGroupMembers.includes(d.id);
                  return (
                    <Pressable
                      key={d.id}
                      onPress={() =>
                        setNewGroupMembers((prev) =>
                          selected ? prev.filter((x) => x !== d.id) : [...prev, d.id],
                        )
                      }
                      style={[styles.sheetRow, { flexDirection: 'row', justifyContent: 'space-between' }]}
                    >
                      <Text style={{ color: theme.text }}>{d.fullName}</Text>
                      <Ionicons name={selected ? 'checkbox' : 'square-outline'} size={20} color={CKC.gold} />
                    </Pressable>
                  );
                })}
            </ScrollView>
            <Pressable onPress={() => void handleCreateGroup()} style={styles.primaryGoldBtn}>
              <Text style={styles.primaryGoldBtnText}>Create Group</Text>
            </Pressable>
            <Pressable onPress={() => setShowCreateGroup(false)} style={styles.closeModalBtn}>
              <Text style={{ color: theme.muted, fontWeight: '600' }}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Ringtone & Privacy Settings Modal */}
      <Modal visible={showSettingsModal} transparent animationType="slide" onRequestClose={() => setShowSettingsModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.sheetCard, { backgroundColor: theme.surface }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>CKC Connect Privacy &amp; Ringtones</Text>
            {boot?.preferences && (
              <ScrollView style={{ maxHeight: 380 }}>
                {[
                  { key: 'showOnlineStatus', label: 'Show Online Status', val: boot.preferences.showOnlineStatus },
                  { key: 'showLastSeen', label: 'Show Last Seen', val: boot.preferences.showLastSeen },
                  { key: 'showReadReceipts', label: 'Send Read Receipts (Blue Ticks)', val: boot.preferences.showReadReceipts },
                  { key: 'vibrate', label: 'Vibrate on Incoming Calls', val: boot.preferences.vibrate },
                  { key: 'silentMode', label: 'Silent Notification Mode', val: boot.preferences.silentMode },
                ].map((pref) => (
                  <View key={pref.key} style={styles.switchRow}>
                    <Text style={{ color: theme.text, fontSize: 13 }}>{pref.label}</Text>
                    <Switch
                      value={pref.val}
                      onValueChange={(v) =>
                        ckcApi
                          .updateConnectV2Preferences({ [pref.key]: v })
                          .then(() => queryClient.invalidateQueries({ queryKey: ['ckc-connect-v2-boot'] }))
                      }
                    />
                  </View>
                ))}
                <Text style={{ color: CKC.gold, fontSize: 12, fontWeight: '700', marginTop: 12, marginBottom: 6 }}>
                  Voice Call Ringtone
                </Text>
                {RINGTONE_OPTIONS.map((rt) => (
                  <Pressable
                    key={rt.id}
                    onPress={() =>
                      ckcApi
                        .updateConnectV2Preferences({ voiceRingtone: rt.id })
                        .then(() => queryClient.invalidateQueries({ queryKey: ['ckc-connect-v2-boot'] }))
                    }
                    style={[styles.sheetRow, { flexDirection: 'row', justifyContent: 'space-between' }]}
                  >
                    <Text style={{ color: theme.text, fontSize: 13 }}>{rt.label}</Text>
                    {boot.preferences.voiceRingtone === rt.id && (
                      <Ionicons name="checkmark-circle" size={18} color={CKC.gold} />
                    )}
                  </Pressable>
                ))}
              </ScrollView>
            )}
            <Pressable onPress={() => setShowSettingsModal(false)} style={styles.closeModalBtn}>
              <Text style={{ color: CKC.gold, fontWeight: '700' }}>Done</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <TeamConnectCallModal
        visible={Boolean(effectiveCall)}
        call={effectiveCall}
        currentUserName={user?.fullName ?? 'CKC Staff'}
        onLeave={() => {
          if (incomingCall) setDismissedCallIds((prev) => [...prev, incomingCall.id]);
          setActiveCall(null);
        }}
        onEndForAll={async (callId) => {
          await ckcApi.signalConnectV2Call(callId, { signalType: 'state', status: 'ended' });
          if (incomingCall) setDismissedCallIds((prev) => [...prev, incomingCall.id]);
          setActiveCall(null);
          await refetchBoot();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hubHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  brandKicker: { fontSize: 10, fontWeight: '800', letterSpacing: 1.8 },
  brandTitle: { fontSize: 22, fontWeight: '800' },
  goldPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: CKC.gold,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  goldPillText: { color: CKC.black, fontSize: 12, fontWeight: '800' },
  topTabs: { flexDirection: 'row', borderBottomWidth: 1 },
  topTabItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 11,
  },
  topTabLabel: { fontSize: 12, fontWeight: '700' },
  searchBarWrap: { paddingHorizontal: 14, paddingVertical: 8 },
  searchInput: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 9, fontSize: 13 },
  filterStrip: { maxHeight: 42, marginBottom: 4 },
  filterPill: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    alignSelf: 'center',
  },
  convRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: CKC.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: CKC.ivory, fontSize: 14, fontWeight: '800' },
  onlineDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: CKC.success,
    borderWidth: 2,
    borderColor: CKC.white,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  convTitle: { fontSize: 14, fontWeight: '700', flex: 1 },
  unreadBadge: {
    backgroundColor: CKC.gold,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadText: { color: CKC.black, fontSize: 11, fontWeight: '800' },
  iconBtn: { padding: 6 },
  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 8 },
  emptyTitle: { fontSize: 15, fontWeight: '700' },
  emptySub: { fontSize: 12, textAlign: 'center' },
  threadHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  threadTitle: { fontSize: 15, fontWeight: '800' },
  threadSub: { fontSize: 11 },
  pinnedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  pinnedText: { fontSize: 12, fontWeight: '600', flex: 1 },
  datePillWrap: { alignItems: 'center', marginVertical: 6 },
  datePill: { fontSize: 11, fontWeight: '600', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999 },
  bubble: { maxWidth: '82%', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  senderTag: { color: CKC.gold, fontSize: 11, fontWeight: '700', marginBottom: 2 },
  msgText: { fontSize: 14, lineHeight: 20 },
  msgImage: { width: 210, height: 150, borderRadius: 10, marginBottom: 6 },
  voiceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 190, marginBottom: 4 },
  playCircle: { width: 32, height: 32, borderRadius: 16, backgroundColor: CKC.gold, alignItems: 'center', justifyContent: 'center' },
  waveBar: { height: 4, borderRadius: 2, backgroundColor: 'rgba(200,164,93,0.45)', marginTop: 4 },
  speedPill: { backgroundColor: 'rgba(0,0,0,0.25)', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 8 },
  speedText: { color: CKC.gold, fontSize: 10, fontWeight: '800' },
  docBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(0,0,0,0.2)',
    padding: 8,
    borderRadius: 10,
    marginBottom: 4,
  },
  recordCard: {
    backgroundColor: 'rgba(200,164,93,0.14)',
    borderLeftWidth: 3,
    borderLeftColor: CKC.gold,
    padding: 8,
    borderRadius: 8,
    marginBottom: 4,
  },
  recordTag: { color: CKC.gold, fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  recordTitle: { color: CKC.white, fontSize: 12, fontWeight: '700', marginTop: 2 },
  recordSub: { color: '#D6CFC2', fontSize: 11 },
  reactRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 },
  reactChip: { backgroundColor: 'rgba(0,0,0,0.22)', color: CKC.white, fontSize: 11, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 },
  msgMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 4 },
  editedTxt: { color: 'rgba(255,255,255,0.65)', fontSize: 10, fontStyle: 'italic' },
  timeTxt: { fontSize: 10 },
  replyBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderTopWidth: 1 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, paddingHorizontal: 10, paddingTop: 8, borderTopWidth: 1 },
  compBtn: { padding: 8 },
  compInput: { flex: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, fontSize: 14, maxHeight: 110 },
  sendCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: CKC.gold, alignItems: 'center', justifyContent: 'center' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end', padding: 14 },
  sheetCard: { borderRadius: 22, padding: 16, gap: 4 },
  modalTitle: { fontSize: 16, fontWeight: '800', marginBottom: 10 },
  emojiBar: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 8 },
  emojiBtn: { padding: 6 },
  sheetRow: { paddingVertical: 12, paddingHorizontal: 6 },
  closeModalBtn: { alignItems: 'center', paddingVertical: 12, marginTop: 4 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 },
  primaryGoldBtn: { backgroundColor: CKC.gold, borderRadius: 12, paddingVertical: 12, alignItems: 'center', marginTop: 8 },
  primaryGoldBtnText: { color: CKC.black, fontSize: 14, fontWeight: '800' },
});
