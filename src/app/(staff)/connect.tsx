import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  RecordingPresets,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioRecorder,
} from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  type ActiveCallSession,
  TeamConnectCallModal,
} from '@/components/TeamConnectCallModal';
import { isStaffUser } from '@/permissions/rbac';
import {
  ApiError,
  ckcApi,
  getStoredAuthToken,
  resolveApiBaseUrl,
} from '@/services/apiClient';
import { requestCkcPermission } from '@/services/permissions';
import { useAuthStore } from '@/state/authStore';
import { getInitials } from '@/utils/format';

const REACTIONS = ['🔥', '❤️', '👍', '✅', '♟️'];

type ConnectFilter = 'all' | 'unread' | 'pinned' | 'calls';

function formatMsgTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function formatRelative(iso: string): string {
  const diffMin = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 60) return `${diffMin} mins`;
  const hrs = Math.floor(diffMin / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

function VoiceNoteBadge({
  uri,
  authToken,
  durationSec,
}: {
  uri: string;
  authToken: string | null;
  durationSec?: number | null;
}) {
  const [playing, setPlaying] = useState(false);
  const fullUrl = `${resolveApiBaseUrl()}${uri}`;
  const player = useAudioPlayer(
    authToken
      ? { uri: fullUrl, headers: { Authorization: `Bearer ${authToken}` } }
      : null,
  );

  const togglePlay = () => {
    try {
      if (playing) {
        player.pause();
        setPlaying(false);
      } else {
        player.seekTo(0);
        player.play();
        setPlaying(true);
      }
    } catch {
      setPlaying(false);
    }
  };

  return (
    <Pressable onPress={togglePlay} style={styles.voicePill}>
      <Ionicons
        name={playing ? 'pause-circle' : 'play-circle'}
        size={22}
        color="#4ADE80"
      />
      <Text style={styles.voiceText}>
        {playing ? 'Playing Voice Note...' : `Voice Note${durationSec ? ` (${durationSec}s)` : ''}`}
      </Text>
    </Pressable>
  );
}

export default function CkcTeamConnectScreen() {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const [viewMode, setViewMode] = useState<'hub' | 'thread'>('hub');
  const [filter, setFilter] = useState<ConnectFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [showDirectory, setShowDirectory] = useState(false);
  const [showMediaGallery, setShowMediaGallery] = useState(false);
  const [composerText, setComposerText] = useState('');
  const [replyTo, setReplyTo] = useState<{ id: string; senderName: string; snippet: string } | null>(
    null,
  );
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [selectedMsgId, setSelectedMsgId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [inCallSession, setInCallSession] = useState<ActiveCallSession | null>(null);

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  useEffect(() => {
    getStoredAuthToken().then(setAuthToken).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!isRecording) return;
    const t = setInterval(() => setRecordingSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [isRecording]);

  const authorized = isStaffUser(user);

  const wsQuery = useQuery({
    queryKey: ['staff-connect', searchQuery],
    enabled: authorized,
    refetchInterval: inCallSession ? 3_000 : 12_000,
    refetchIntervalInBackground: false,
    queryFn: async () => {
      const res = await ckcApi.getConnectWorkspace(searchQuery || undefined);
      const lastMsg = res.messages[res.messages.length - 1];
      if (lastMsg && res.unreadCount > 0 && viewMode === 'thread') {
        ckcApi.markConnectRead({ lastReadMessageId: lastMsg.id }).catch(() => undefined);
      }
      return res;
    },
  });

  const ws = wsQuery.data;

  const liveCallSession =
    inCallSession && ws?.activeCall?.id === inCallSession.id
      ? ws.activeCall
      : inCallSession;

  const messages = useMemo(() => ws?.messages ?? [], [ws?.messages]);
  const lastMessage = messages[messages.length - 1];

  if (!authorized) {
    return <Redirect href="/(player)" />;
  }

  const handleSendText = async () => {
    const text = composerText.trim();
    if (!text) return;
    setSending(true);
    try {
      if (editingMsgId) {
        await ckcApi.patchConnectMessage(editingMsgId, { bodyText: text });
        setEditingMsgId(null);
      } else {
        const mentionMatches = Array.from(text.matchAll(/@([a-zA-Z0-9._-]+)/g)).map(
          (m) => m[1]!,
        );
        await ckcApi.sendConnectMessage({
          bodyText: text,
          messageType: 'text',
          replyToId: replyTo?.id,
          mentions: mentionMatches,
        });
      }
      setComposerText('');
      setReplyTo(null);
      queryClient.invalidateQueries({ queryKey: ['staff-connect'] });
    } catch (err) {
      Alert.alert('Message Error', err instanceof ApiError ? err.message : 'Unable to send.');
    } finally {
      setSending(false);
    }
  };

  const handleSendPhoto = async (useCamera: boolean) => {
    if (useCamera) {
      const camPerm = await requestCkcPermission('camera');
      if (camPerm !== 'granted') {
        Alert.alert('Camera Permission', 'Enable Camera access in App Permissions to capture photos.');
        return;
      }
    } else {
      const libPerm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!libPerm.granted) {
        Alert.alert('Gallery Permission', 'Enable photo library access to share images.');
        return;
      }
    }

    const res = useCamera
      ? await ImagePicker.launchCameraAsync({ quality: 0.65, base64: true })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.65,
          base64: true,
        });

    if (res.canceled || !res.assets[0]?.base64) return;
    setSending(true);
    try {
      await ckcApi.sendConnectMessage({
        bodyText: composerText.trim(),
        messageType: 'image',
        replyToId: replyTo?.id,
        attachment: {
          kind: 'image',
          fileName: `staff-photo-${Date.now()}.jpg`,
          mimeType: 'image/jpeg',
          dataBase64: res.assets[0].base64,
        },
      });
      setComposerText('');
      setReplyTo(null);
      setViewMode('thread');
      queryClient.invalidateQueries({ queryKey: ['staff-connect'] });
    } catch (err) {
      Alert.alert('Upload Failed', err instanceof ApiError ? err.message : 'Image send failed.');
    } finally {
      setSending(false);
    }
  };

  const handleToggleVoiceNote = async () => {
    if (!isRecording) {
      const micPerm = await requestCkcPermission('microphone');
      if (micPerm !== 'granted') {
        Alert.alert(
          'Microphone Permission Needed',
          'Grant Microphone permission to record voice notes for CKC Team Connect.',
        );
        return;
      }
      try {
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        recorder.record();
        setRecordingSec(0);
        setIsRecording(true);
      } catch {
        Alert.alert('Microphone Unavailable', 'Could not start audio recording on this device.');
      }
      return;
    }

    setIsRecording(false);
    try {
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri) return;
      const base64 = await FileSystem.readAsStringAsync(uri, { encoding: 'base64' });
      setSending(true);
      await ckcApi.sendConnectMessage({
        bodyText: '',
        messageType: 'voice_note',
        replyToId: replyTo?.id,
        attachment: {
          kind: 'voice_note',
          fileName: `voice-${Date.now()}.m4a`,
          mimeType: 'audio/m4a',
          dataBase64: base64,
          durationSec: Math.max(1, recordingSec),
        },
      });
      setReplyTo(null);
      queryClient.invalidateQueries({ queryKey: ['staff-connect'] });
    } catch (err) {
      Alert.alert(
        'Voice Note Error',
        err instanceof ApiError ? err.message : 'Unable to send voice note.',
      );
    } finally {
      setSending(false);
    }
  };

  const handleStartCall = async (callType: 'audio' | 'video') => {
    const micState = await requestCkcPermission('microphone');
    if (micState !== 'granted') {
      Alert.alert('Microphone Needed', 'Allow Microphone access for in-app Staff calls.');
      return;
    }
    if (callType === 'video') {
      const camState = await requestCkcPermission('camera');
      if (camState !== 'granted') {
        Alert.alert('Camera Needed', 'Allow Camera access for in-app Staff video calls.');
        return;
      }
    }
    try {
      const res = await ckcApi.startConnectCall(callType);
      setInCallSession({
        id: res.call.id,
        roomName: `ckc-${res.call.id}`,
        callType,
        startedByName: user?.fullName || 'CKC Official',
        participants: [
          { userId: user?.id || 'self', name: user?.fullName || 'CKC Official', role: user?.role || 'staff' },
        ],
        startedAt: new Date().toISOString(),
      });
      queryClient.invalidateQueries({ queryKey: ['staff-connect'] });
    } catch (err) {
      Alert.alert('Call Failed', err instanceof ApiError ? err.message : 'Could not start in-app call.');
    }
  };

  const handleJoinActiveCall = async (call: NonNullable<typeof ws>['activeCall']) => {
    if (!call) return;
    const micState = await requestCkcPermission('microphone');
    if (micState !== 'granted') {
      Alert.alert('Microphone Needed', 'Allow Microphone access to join Staff calls.');
      return;
    }
    if (call.callType === 'video') {
      const camState = await requestCkcPermission('camera');
      if (camState !== 'granted') {
        Alert.alert('Camera Needed', 'Allow Camera access to join Staff video calls.');
        return;
      }
    }
    try {
      await ckcApi.joinConnectCall(call.id);
      setInCallSession(call);
      queryClient.invalidateQueries({ queryKey: ['staff-connect'] });
    } catch {
      Alert.alert('Call Error', 'Unable to join active staff call.');
    }
  };

  const handleEndCallForAll = async (callId: string) => {
    try {
      await ckcApi.endConnectCall(callId);
    } catch {
      // Close UI cleanly even if call already ended on server.
    } finally {
      setInCallSession(null);
      queryClient.invalidateQueries({ queryKey: ['staff-connect'] });
    }
  };

  const handleReact = async (msgId: string, emoji: string) => {
    await ckcApi.patchConnectMessage(msgId, { reactionEmoji: emoji }).catch(() => undefined);
    setSelectedMsgId(null);
    queryClient.invalidateQueries({ queryKey: ['staff-connect'] });
  };

  const handlePin = async (msgId: string, currentlyPinned: boolean) => {
    await ckcApi.patchConnectMessage(msgId, { isPinned: !currentlyPinned }).catch(() => undefined);
    setSelectedMsgId(null);
    queryClient.invalidateQueries({ queryKey: ['staff-connect'] });
  };

  const handleDelete = async (msgId: string) => {
    await ckcApi.patchConnectMessage(msgId, { isDeleted: true }).catch(() => undefined);
    setSelectedMsgId(null);
    queryClient.invalidateQueries({ queryKey: ['staff-connect'] });
  };

  return (
    <LinearGradient
      colors={['#101114', '#17181E', '#0D0E12']}
      style={[styles.root, { paddingTop: Math.max(insets.top, 12) }]}
    >
      {viewMode === 'hub' ? (
        <ScrollView
          contentContainerStyle={styles.hubScroll}
          refreshControl={
            <RefreshControl
              refreshing={wsQuery.isRefetching}
              onRefresh={() => {
                wsQuery.refetch();
              }}
              tintColor="#FFFFFF"
            />
          }
          showsVerticalScrollIndicator={false}
        >
          {/* Top Header */}
          <View style={styles.hubHeader}>
            <Text style={styles.hubTitle}>Chats</Text>
            <View style={styles.headerActions}>
              <Pressable onPress={() => setShowSearch((s) => !s)} style={styles.circleGlass}>
                <Ionicons name="search-outline" size={18} color="#FFFFFF" />
              </Pressable>
              <Pressable onPress={() => handleSendPhoto(true)} style={styles.circleGlass}>
                <Ionicons name="camera-outline" size={18} color="#FFFFFF" />
              </Pressable>
              <Pressable onPress={() => setShowDirectory(true)} style={styles.circleGlass}>
                <Ionicons name="ellipsis-vertical" size={18} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>

          {showSearch ? (
            <View style={styles.searchPill}>
              <Ionicons name="search" size={16} color="#9CA3AF" />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search Team Connect messages..."
                placeholderTextColor="#6B7280"
                style={styles.searchInput}
              />
              {searchQuery ? (
                <Pressable onPress={() => setSearchQuery('')}>
                  <Ionicons name="close-circle" size={16} color="#9CA3AF" />
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {/* Horizontal Live Staff Avatars Strip */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.storiesRow}
          >
            <Pressable
              onPress={() => handleStartCall('audio')}
              style={styles.storyItem}
            >
              <View style={styles.storyAvatar}>
                <Text style={styles.storyInitial}>{getInitials(user?.fullName || 'Me')}</Text>
                <View style={styles.storyPlus}>
                  <Ionicons name="add" size={11} color="#111827" />
                </View>
              </View>
              <Text style={styles.storyName}>Me</Text>
            </Pressable>

            {(ws?.staffDirectory ?? []).slice(0, 8).map((member, idx) => {
              const isLiveStarter =
                ws?.activeCall && ws.activeCall.startedByName === member.fullName;
              return (
                <Pressable
                  key={member.id}
                  onPress={() =>
                    isLiveStarter && ws?.activeCall
                      ? handleJoinActiveCall(ws.activeCall)
                      : setViewMode('thread')
                  }
                  style={styles.storyItem}
                >
                  <View
                    style={[
                      styles.storyAvatar,
                      isLiveStarter && styles.storyAvatarLive,
                    ]}
                  >
                    <Text style={styles.storyInitial}>{getInitials(member.fullName)}</Text>
                    {isLiveStarter ? (
                      <View style={styles.liveBadge}>
                        <Text style={styles.liveBadgeText}>Live</Text>
                      </View>
                    ) : idx < 4 ? (
                      <View style={styles.onlineDotSmall} />
                    ) : null}
                  </View>
                  <Text style={styles.storyName} numberOfLines={1}>
                    {member.fullName.split(' ')[0]}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Filter Pills */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            {(
              [
                ['all', 'All'],
                ['unread', `Unread${ws?.unreadCount ? ` (${ws.unreadCount})` : ''}`],
                ['pinned', `Pinned (${ws?.pinnedMessages.length ?? 0})`],
                ['calls', `Calls (${ws?.callHistory.length ?? 0})`],
              ] as [ConnectFilter, string][]
            ).map(([key, label]) => {
              const active = filter === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => setFilter(key)}
                  style={[styles.filterPill, active && styles.filterPillActive]}
                >
                  <Text style={[styles.filterText, active && styles.filterTextActive]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Active In-App Call Banner */}
          {ws?.activeCall ? (
            <Pressable
              onPress={() => handleJoinActiveCall(ws.activeCall)}
              style={styles.activeCallCard}
            >
              <View style={styles.activeCallLeft}>
                <View style={styles.liveDotRed} />
                <View>
                  <Text style={styles.activeCallTitle}>
                    Live {ws.activeCall.callType.toUpperCase()} Call • {ws.activeCall.startedByName}
                  </Text>
                  <Text style={styles.activeCallSub}>
                    {ws.activeCall.participants.length} in room • Tap to join in-app
                  </Text>
                </View>
              </View>
              <View style={styles.joinChip}>
                <Text style={styles.joinChipText}>Join</Text>
              </View>
            </Pressable>
          ) : null}

          {/* Main Channel Row & Filtered Content */}
          {filter === 'calls' ? (
            <View style={styles.listWrap}>
              <View style={styles.quickCallRow}>
                <Pressable onPress={() => handleStartCall('audio')} style={styles.quickCallBtn}>
                  <Ionicons name="call-outline" size={18} color="#4ADE80" />
                  <Text style={styles.quickCallText}>New In-App Voice Call</Text>
                </Pressable>
                <Pressable onPress={() => handleStartCall('video')} style={styles.quickCallBtn}>
                  <Ionicons name="videocam-outline" size={18} color="#60A5FA" />
                  <Text style={styles.quickCallText}>New In-App Video Call</Text>
                </Pressable>
              </View>
              {(ws?.callHistory ?? []).map((c) => (
                <View key={c.id} style={styles.chatRow}>
                  <View style={styles.chatAvatar}>
                    <Ionicons
                      name={c.callType === 'video' ? 'videocam' : 'call'}
                      size={18}
                      color="#FFFFFF"
                    />
                  </View>
                  <View style={styles.chatRowBody}>
                    <Text style={styles.chatName}>
                      {c.startedByName} ({c.callType})
                    </Text>
                    <Text style={styles.chatPreview}>Status: {c.status}</Text>
                  </View>
                  <Text style={styles.chatTime}>{formatRelative(c.startedAt)}</Text>
                </View>
              ))}
            </View>
          ) : filter === 'pinned' ? (
            <View style={styles.listWrap}>
              {(ws?.pinnedMessages ?? []).map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => setViewMode('thread')}
                  style={styles.chatRow}
                >
                  <View style={styles.chatAvatar}>
                    <Ionicons name="pin" size={17} color="#FBBF24" />
                  </View>
                  <View style={styles.chatRowBody}>
                    <Text style={styles.chatName}>{p.senderName}</Text>
                    <Text style={styles.chatPreview} numberOfLines={2}>
                      {p.bodyText}
                    </Text>
                  </View>
                </Pressable>
              ))}
              {(ws?.pinnedMessages.length ?? 0) === 0 ? (
                <Text style={styles.emptyText}>No pinned messages yet.</Text>
              ) : null}
            </View>
          ) : (
            <View style={styles.listWrap}>
              <Pressable onPress={() => setViewMode('thread')} style={styles.chatRow}>
                <View style={styles.chatAvatar}>
                  <Text style={styles.chatAvatarText}>CK</Text>
                  <View style={styles.onlineDotSmall} />
                </View>
                <View style={styles.chatRowBody}>
                  <Text style={styles.chatName}>{ws?.channelName || 'CKC Staff Lounge'}</Text>
                  <View style={styles.previewRow}>
                    <Ionicons name="checkmark-done" size={14} color="#9CA3AF" />
                    <Text style={styles.chatPreview} numberOfLines={1}>
                      {lastMessage
                        ? `${lastMessage.senderName}: ${lastMessage.bodyText || lastMessage.messageType}`
                        : 'Tap to open private staff channel'}
                    </Text>
                  </View>
                </View>
                <View style={styles.chatRowRight}>
                  <Text style={styles.chatTime}>
                    {lastMessage ? formatRelative(lastMessage.createdAt) : 'Now'}
                  </Text>
                  {ws && ws.unreadCount > 0 ? (
                    <View style={styles.unreadBadge}>
                      <Text style={styles.unreadText}>{ws.unreadCount}</Text>
                    </View>
                  ) : null}
                </View>
              </Pressable>

              {(ws?.staffDirectory ?? []).slice(0, 6).map((member) => (
                <Pressable
                  key={member.id}
                  onPress={() => setViewMode('thread')}
                  style={styles.chatRow}
                >
                  <View style={styles.chatAvatar}>
                    <Text style={styles.chatAvatarText}>{getInitials(member.fullName)}</Text>
                    <View style={styles.onlineDotSmall} />
                  </View>
                  <View style={styles.chatRowBody}>
                    <Text style={styles.chatName}>{member.fullName}</Text>
                    <Text style={styles.chatPreview} numberOfLines={1}>
                      {member.designation || member.role.toUpperCase()} • Tap to message in lounge
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color="#6B7280" />
                </Pressable>
              ))}
            </View>
          )}
        </ScrollView>
      ) : (
        /* THREAD VIEW (Right Screen Style) */
        <KeyboardAvoidingView
          style={styles.threadWrap}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {/* Thread Header */}
          <View style={styles.threadHeader}>
            <Pressable onPress={() => setViewMode('hub')} style={styles.circleGlass}>
              <Ionicons name="chevron-back" size={20} color="#FFFFFF" />
            </Pressable>
            <View style={styles.threadAvatar}>
              <Text style={styles.chatAvatarText}>CK</Text>
              <View style={styles.onlineDotSmall} />
            </View>
            <View style={styles.threadTitleCol}>
              <Text style={styles.threadTitle} numberOfLines={1}>
                {ws?.channelName || 'CKC Staff Lounge'}
              </Text>
              <Text style={styles.threadOnline}>
                {ws?.typingUsers.length
                  ? `${ws.typingUsers.join(', ')} typing...`
                  : `Online • ${ws?.staffDirectory.length ?? 0} officials`}
              </Text>
            </View>
            <Pressable onPress={() => handleStartCall('audio')} style={styles.circleGlass}>
              <Ionicons name="call-outline" size={18} color="#FFFFFF" />
            </Pressable>
            <Pressable onPress={() => handleStartCall('video')} style={styles.circleGlass}>
              <Ionicons name="videocam-outline" size={18} color="#FFFFFF" />
            </Pressable>
            <Pressable onPress={() => setShowMediaGallery(true)} style={styles.circleGlass}>
              <Ionicons name="ellipsis-vertical" size={18} color="#FFFFFF" />
            </Pressable>
          </View>

          {ws?.activeCall ? (
            <Pressable
              onPress={() => handleJoinActiveCall(ws.activeCall)}
              style={[styles.activeCallCard, { marginHorizontal: 16, marginBottom: 8 }]}
            >
              <View style={styles.activeCallLeft}>
                <View style={styles.liveDotRed} />
                <Text style={styles.activeCallTitle}>
                  In-App {ws.activeCall.callType.toUpperCase()} Call Active
                </Text>
              </View>
              <View style={styles.joinChip}>
                <Text style={styles.joinChipText}>Join</Text>
              </View>
            </Pressable>
          ) : null}

          <ScrollView
            contentContainerStyle={styles.messagesScroll}
            showsVerticalScrollIndicator={false}
          >
            {messages.map((msg) => {
              const isMine = msg.senderUserId === user?.id;
              const isSelected = selectedMsgId === msg.id;
              const reactionEntries = Object.entries(msg.reactions || {}).filter(
                ([, list]) => list.length > 0,
              );

              return (
                <View key={msg.id} style={styles.msgGroup}>
                  <Text style={[styles.msgTimeGreen, isMine && { textAlign: 'right' }]}>
                    {formatMsgTime(msg.createdAt)}
                  </Text>

                  <Pressable
                    onLongPress={() => setSelectedMsgId(isSelected ? null : msg.id)}
                    onPress={() => setSelectedMsgId(isSelected ? null : msg.id)}
                    style={[
                      styles.bubble,
                      isMine ? styles.bubbleMine : styles.bubbleTheirs,
                    ]}
                  >
                    {!isMine ? (
                      <Text style={styles.bubbleSender}>{msg.senderName}</Text>
                    ) : null}

                    {msg.replyPreview ? (
                      <View style={styles.replyBox}>
                        <Text style={styles.replyName}>{msg.replyPreview.senderName}</Text>
                        <Text style={styles.replySnippet} numberOfLines={1}>
                          {msg.replyPreview.snippet}
                        </Text>
                      </View>
                    ) : null}

                    {msg.isDeleted ? (
                      <Text style={styles.deletedText}>Message deleted</Text>
                    ) : (
                      <>
                        {msg.bodyText ? (
                          <Text style={styles.bubbleText}>{msg.bodyText}</Text>
                        ) : null}
                        {msg.attachments.map((att) =>
                          att.kind === 'image' ? (
                            <Image
                              key={att.id}
                              source={{
                                uri: `${resolveApiBaseUrl()}${att.mediaPath}`,
                                headers: authToken
                                  ? { Authorization: `Bearer ${authToken}` }
                                  : undefined,
                              }}
                              style={styles.msgImage}
                            />
                          ) : att.kind === 'voice_note' ? (
                            <VoiceNoteBadge
                              key={att.id}
                              uri={att.mediaPath}
                              authToken={authToken}
                              durationSec={att.durationSec}
                            />
                          ) : null,
                        )}
                      </>
                    )}
                  </Pressable>

                  {reactionEntries.length > 0 ? (
                    <View style={[styles.reactionsRow, isMine && { justifyContent: 'flex-end' }]}>
                      {reactionEntries.map(([emoji, users]) => (
                        <Pressable
                          key={emoji}
                          onPress={() => handleReact(msg.id, emoji)}
                          style={styles.reactionChip}
                        >
                          <Text style={styles.reactionText}>
                            {emoji} {String(users.length).padStart(2, '0')}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}

                  {isSelected && !msg.isDeleted ? (
                    <View style={styles.actionTray}>
                      {REACTIONS.map((em) => (
                        <Pressable
                          key={em}
                          onPress={() => handleReact(msg.id, em)}
                          style={styles.trayBtn}
                        >
                          <Text>{em}</Text>
                        </Pressable>
                      ))}
                      <Pressable
                        onPress={() => {
                          setReplyTo({
                            id: msg.id,
                            senderName: msg.senderName,
                            snippet: msg.bodyText || msg.messageType,
                          });
                          setSelectedMsgId(null);
                        }}
                        style={styles.trayBtn}
                      >
                        <Ionicons name="arrow-undo" size={14} color="#FFFFFF" />
                      </Pressable>
                      <Pressable
                        onPress={() => handlePin(msg.id, msg.isPinned)}
                        style={styles.trayBtn}
                      >
                        <Ionicons
                          name={msg.isPinned ? 'pin' : 'pin-outline'}
                          size={14}
                          color="#FBBF24"
                        />
                      </Pressable>
                      {isMine ? (
                        <Pressable onPress={() => handleDelete(msg.id)} style={styles.trayBtn}>
                          <Ionicons name="trash-outline" size={14} color="#EF4444" />
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </ScrollView>

          {replyTo ? (
            <View style={styles.replyBanner}>
              <Text style={styles.replyBannerText} numberOfLines={1}>
                Replying to {replyTo.senderName}: {replyTo.snippet}
              </Text>
              <Pressable onPress={() => setReplyTo(null)}>
                <Ionicons name="close" size={16} color="#9CA3AF" />
              </Pressable>
            </View>
          ) : null}

          {/* Bottom Composer Pill */}
          <View style={styles.composerBar}>
            <View style={styles.composerPill}>
              <TextInput
                value={composerText}
                onChangeText={(t) => {
                  setComposerText(t);
                  if (t.length % 5 === 1) ckcApi.pingConnectTyping().catch(() => undefined);
                }}
                placeholder={isRecording ? `Recording ${recordingSec}s...` : 'Type here'}
                placeholderTextColor="#6B7280"
                style={styles.composerInput}
                multiline
              />
              <Pressable onPress={() => handleSendPhoto(true)} style={styles.composerIcon}>
                <Ionicons name="camera-outline" size={20} color="#9CA3AF" />
              </Pressable>
              <Pressable onPress={handleToggleVoiceNote} style={styles.composerIcon}>
                <Ionicons
                  name={isRecording ? 'stop-circle' : 'mic-outline'}
                  size={20}
                  color={isRecording ? '#EF4444' : '#9CA3AF'}
                />
              </Pressable>
            </View>

            <Pressable
              disabled={sending}
              onPress={() =>
                composerText.trim() ? handleSendText() : handleSendPhoto(false)
              }
              style={styles.sendCircle}
            >
              <Ionicons
                name={composerText.trim() ? 'send' : 'add'}
                size={20}
                color="#FFFFFF"
              />
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      )}

      {/* Built-In In-App Voice & Video Call Modal */}
      <TeamConnectCallModal
        key={liveCallSession?.id || 'idle'}
        visible={Boolean(liveCallSession)}
        call={liveCallSession}
        currentUserName={user?.fullName || 'CKC Official'}
        onLeave={() => setInCallSession(null)}
        onEndForAll={handleEndCallForAll}
      />

      {/* Staff Directory Modal */}
      <Modal visible={showDirectory} transparent animationType="fade">
        <Pressable style={styles.modalBackdrop} onPress={() => setShowDirectory(false)}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Authorized CKC Officials</Text>
            <ScrollView style={{ maxHeight: 340 }}>
              {(ws?.staffDirectory ?? []).map((m) => (
                <View key={m.id} style={styles.dirRow}>
                  <View style={styles.chatAvatar}>
                    <Text style={styles.chatAvatarText}>{getInitials(m.fullName)}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.chatName}>{m.fullName}</Text>
                    <Text style={styles.chatPreview}>{m.designation || m.role}</Text>
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>

      {/* Shared Media Modal */}
      <Modal visible={showMediaGallery} transparent animationType="fade">
        <Pressable style={styles.modalBackdrop} onPress={() => setShowMediaGallery(false)}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Shared Media ({ws?.sharedMedia.length ?? 0})</Text>
            <ScrollView style={{ maxHeight: 340 }}>
              {(ws?.sharedMedia ?? []).map((item) => (
                <View key={item.id} style={styles.dirRow}>
                  <Ionicons name="image-outline" size={20} color="#4ADE80" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.chatName} numberOfLines={1}>{item.fileName}</Text>
                    <Text style={styles.chatPreview}>By {item.senderName}</Text>
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hubScroll: { paddingHorizontal: 18, paddingBottom: 108, gap: 18 },
  hubHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  hubTitle: { color: '#FFFFFF', fontSize: 28, fontWeight: '800', letterSpacing: -0.4 },
  headerActions: { flexDirection: 'row', gap: 10 },
  circleGlass: {
    width: 38,
    height: 38,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.09)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  searchInput: { flex: 1, color: '#FFFFFF', fontSize: 14 },
  storiesRow: { gap: 14, paddingVertical: 2 },
  storyItem: { alignItems: 'center', gap: 6, width: 58 },
  storyAvatar: {
    width: 54,
    height: 54,
    borderRadius: 999,
    backgroundColor: '#252730',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  storyAvatarLive: { borderColor: '#EF4444', borderWidth: 2 },
  storyInitial: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  storyPlus: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 18,
    height: 18,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveBadge: {
    position: 'absolute',
    bottom: -4,
    backgroundColor: '#EF4444',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
  },
  liveBadgeText: { color: '#FFFFFF', fontSize: 9, fontWeight: '800' },
  onlineDotSmall: {
    position: 'absolute',
    top: 1,
    left: 1,
    width: 11,
    height: 11,
    borderRadius: 999,
    backgroundColor: '#4ADE80',
    borderWidth: 2,
    borderColor: '#131418',
  },
  storyName: { color: '#D1D5DB', fontSize: 11.5, fontWeight: '600' },
  filterRow: { gap: 8 },
  filterPill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  filterPillActive: { backgroundColor: 'rgba(255,255,255,0.2)' },
  filterText: { color: '#9CA3AF', fontSize: 13, fontWeight: '600' },
  filterTextActive: { color: '#FFFFFF', fontWeight: '700' },
  activeCallCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  activeCallLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  liveDotRed: { width: 9, height: 9, borderRadius: 999, backgroundColor: '#EF4444' },
  activeCallTitle: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  activeCallSub: { color: '#D1D5DB', fontSize: 11.5 },
  joinChip: {
    backgroundColor: '#EF4444',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  joinChipText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  listWrap: { gap: 14 },
  quickCallRow: { flexDirection: 'row', gap: 10 },
  quickCallBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16,
    paddingVertical: 12,
  },
  quickCallText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  chatRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  chatAvatar: {
    width: 46,
    height: 46,
    borderRadius: 999,
    backgroundColor: '#252730',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatAvatarText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  chatRowBody: { flex: 1, gap: 3 },
  chatName: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  chatPreview: { color: '#9CA3AF', fontSize: 13, flex: 1 },
  chatRowRight: { alignItems: 'flex-end', gap: 6 },
  chatTime: { color: '#9CA3AF', fontSize: 11.5 },
  unreadBadge: {
    minWidth: 19,
    height: 19,
    borderRadius: 999,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  unreadText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  emptyText: { color: '#9CA3AF', textAlign: 'center', marginTop: 20 },
  threadWrap: { flex: 1, paddingBottom: 92 },
  threadHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingBottom: 12,
  },
  threadAvatar: {
    width: 40,
    height: 40,
    borderRadius: 999,
    backgroundColor: '#252730',
    alignItems: 'center',
    justifyContent: 'center',
  },
  threadTitleCol: { flex: 1 },
  threadTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  threadOnline: { color: '#4ADE80', fontSize: 11.5, fontWeight: '600' },
  messagesScroll: { paddingHorizontal: 16, paddingBottom: 16, gap: 12 },
  msgGroup: { gap: 4 },
  msgTimeGreen: { color: '#4ADE80', fontSize: 11, fontWeight: '600', marginBottom: 2 },
  bubble: {
    maxWidth: '82%',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 5,
  },
  bubbleTheirs: {
    alignSelf: 'flex-start',
    backgroundColor: '#23242A',
  },
  bubbleMine: {
    alignSelf: 'flex-end',
    backgroundColor: '#2C2E38',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  bubbleSender: { color: '#D1D5DB', fontSize: 11.5, fontWeight: '700' },
  bubbleText: { color: '#FFFFFF', fontSize: 14, lineHeight: 20 },
  deletedText: { color: '#6B7280', fontStyle: 'italic', fontSize: 13 },
  replyBox: {
    borderLeftWidth: 2,
    borderLeftColor: '#4ADE80',
    paddingLeft: 8,
    marginBottom: 4,
  },
  replyName: { color: '#4ADE80', fontSize: 11, fontWeight: '700' },
  replySnippet: { color: '#9CA3AF', fontSize: 11.5 },
  msgImage: { width: 210, height: 150, borderRadius: 12, marginTop: 4 },
  voicePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  voiceText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '600' },
  reactionsRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  reactionChip: {
    backgroundColor: '#252730',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  reactionText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' },
  actionTray: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#202127',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    marginTop: 2,
  },
  trayBtn: { paddingHorizontal: 4, paddingVertical: 2 },
  replyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 16,
    marginBottom: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#202127',
    borderRadius: 12,
  },
  replyBannerText: { color: '#D1D5DB', fontSize: 12, flex: 1 },
  composerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 6,
  },
  composerPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#202127',
    borderRadius: 999,
    paddingLeft: 16,
    paddingRight: 8,
    minHeight: 46,
  },
  composerInput: { flex: 1, color: '#FFFFFF', fontSize: 14, maxHeight: 90, paddingVertical: 8 },
  composerIcon: { padding: 6 },
  sendCircle: {
    width: 46,
    height: 46,
    borderRadius: 999,
    backgroundColor: '#252730',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
    padding: 16,
  },
  modalSheet: {
    backgroundColor: '#1B1C22',
    borderRadius: 24,
    padding: 18,
    gap: 14,
  },
  modalTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  dirRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
});
