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
import { Redirect } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SpringButton } from '@/components/SpringButton';
import { isStaffUser } from '@/permissions/rbac';
import {
  ApiError,
  ckcApi,
  getStoredAuthToken,
  resolveApiBaseUrl,
} from '@/services/apiClient';
import { requestCkcPermission } from '@/services/permissions';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';

const REACTIONS = ['👍', '✅', '♟️', '🔥', '⚠️'];

function VoiceNoteBadge({
  uri,
  authToken,
  durationSec,
}: {
  uri: string;
  authToken: string | null;
  durationSec?: number | null;
}) {
  const { palette } = useTheme();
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
    <Pressable
      onPress={togglePlay}
      style={[
        styles.voicePill,
        { backgroundColor: palette.surfaceHighlight, borderColor: palette.borderGold },
      ]}
    >
      <Ionicons
        name={playing ? 'pause-circle' : 'play-circle'}
        size={22}
        color={palette.goldBright}
      />
      <Text style={[styles.voiceText, { color: palette.text }]}>
        {playing ? 'Playing Voice Note...' : `Play Voice Note${durationSec ? ` (${durationSec}s)` : ''}`}
      </Text>
    </Pressable>
  );
}

export default function CkcTeamConnectScreen() {
  const { palette } = useTheme();
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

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
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
    queryFn: async () => {
      const res = await ckcApi.getConnectWorkspace(searchQuery || undefined);
      const lastMsg = res.messages[res.messages.length - 1];
      if (lastMsg && res.unreadCount > 0) {
        ckcApi.markConnectRead({ lastReadMessageId: lastMsg.id }).catch(() => undefined);
      }
      return res;
    },
  });

  if (!authorized) {
    return <Redirect href="/(player)" />;
  }

  const ws = wsQuery.data;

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
      Alert.alert('Microphone Needed', 'Allow Microphone access to join Staff calls.');
      return;
    }
    if (callType === 'video') {
      const camState = await requestCkcPermission('camera');
      if (camState !== 'granted') {
        Alert.alert('Camera Needed', 'Allow Camera access for Staff video calls.');
        return;
      }
    }
    try {
      const res = await ckcApi.startConnectCall(callType);
      queryClient.invalidateQueries({ queryKey: ['staff-connect'] });
      if (res.joinUrl) await Linking.openURL(res.joinUrl);
    } catch (err) {
      Alert.alert('Call Failed', err instanceof ApiError ? err.message : 'Could not start call.');
    }
  };

  const handleJoinActiveCall = async (callId: string) => {
    try {
      const res = await ckcApi.joinConnectCall(callId);
      queryClient.invalidateQueries({ queryKey: ['staff-connect'] });
      if (res.joinUrl) await Linking.openURL(res.joinUrl);
    } catch {
      Alert.alert('Call Error', 'Unable to join active staff call.');
    }
  };

  return (
    <ScreenShell
      title="CKC Team Connect"
      subtitle={`Official Staff Group • ${ws?.staffDirectory.length ?? 0} authorized officials`}
      refreshing={wsQuery.isRefetching}
      onRefresh={() => wsQuery.refetch()}
      bottomPadding={108}
    >
      {/* Top Staff Group Controls */}
      <GlassCard goldBorder style={styles.topCard}>
        <View style={styles.topBtns}>
          <Pressable
            onPress={() => handleStartCall('audio')}
            style={[styles.iconChip, { borderColor: palette.success, backgroundColor: palette.successSoft }]}
          >
            <Ionicons name="call-outline" size={16} color={palette.success} />
            <Text style={[styles.chipText, { color: palette.success }]}>Voice Call</Text>
          </Pressable>
          <Pressable
            onPress={() => handleStartCall('video')}
            style={[styles.iconChip, { borderColor: palette.borderGold, backgroundColor: palette.goldSoft }]}
          >
            <Ionicons name="videocam-outline" size={16} color={palette.goldBright} />
            <Text style={[styles.chipText, { color: palette.goldBright }]}>Video Call</Text>
          </Pressable>
          <Pressable
            onPress={() => setShowDirectory(true)}
            style={[styles.iconChip, { borderColor: palette.border }]}
          >
            <Ionicons name="people-outline" size={16} color={palette.text} />
            <Text style={[styles.chipText, { color: palette.text }]}>Staff</Text>
          </Pressable>
          <Pressable
            onPress={() => setShowMediaGallery(true)}
            style={[styles.iconChip, { borderColor: palette.border }]}
          >
            <Ionicons name="images-outline" size={16} color={palette.text} />
            <Text style={[styles.chipText, { color: palette.text }]}>Media</Text>
          </Pressable>
          <Pressable
            onPress={() => setShowSearch((v) => !v)}
            style={[styles.iconChip, { borderColor: palette.border }]}
          >
            <Ionicons name="search-outline" size={16} color={palette.text} />
          </Pressable>
          <Pressable
            onPress={async () => {
              await ckcApi.markConnectRead({ isMuted: !ws?.isMuted }).catch(() => undefined);
              wsQuery.refetch();
            }}
            style={[styles.iconChip, { borderColor: palette.border }]}
          >
            <Ionicons
              name={ws?.isMuted ? 'notifications-off-outline' : 'notifications-outline'}
              size={16}
              color={ws?.isMuted ? palette.warning : palette.textMuted}
            />
          </Pressable>
        </View>

        {showSearch ? (
          <TextInput
            placeholder="Search staff chat & shared files..."
            placeholderTextColor={palette.textSubtle}
            value={searchQuery}
            onChangeText={setSearchQuery}
            style={[
              styles.searchInput,
              { color: palette.text, borderColor: palette.border, backgroundColor: palette.surface },
            ]}
          />
        ) : null}

        {ws?.activeCall ? (
          <View
            style={[
              styles.callBanner,
              { backgroundColor: palette.burgundySoft, borderColor: palette.borderGold },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.callTitle, { color: palette.goldBright }]}>
                LIVE {ws.activeCall.callType.toUpperCase()} CALL IN PROGRESS
              </Text>
              <Text style={[styles.callMeta, { color: palette.text }]}>
                Started by {ws.activeCall.startedByName} •{' '}
                {ws.activeCall.participants.length} joined
              </Text>
            </View>
            <SpringButton
              title="Join"
              onPress={() => handleJoinActiveCall(ws.activeCall!.id)}
              style={{ minWidth: 74 }}
            />
            <SpringButton
              title="End"
              variant="ghost"
              onPress={async () => {
                await ckcApi.endConnectCall(ws.activeCall!.id);
                wsQuery.refetch();
              }}
            />
          </View>
        ) : null}

        {ws?.pinnedMessages && ws.pinnedMessages.length > 0 ? (
          <View style={[styles.pinBar, { borderColor: palette.borderGold, backgroundColor: palette.goldSoft }]}>
            <Ionicons name="pin" size={14} color={palette.goldBright} />
            <Text style={[styles.pinText, { color: palette.text }]} numberOfLines={2}>
              Pinned ({ws.pinnedMessages[0]!.senderName}): {ws.pinnedMessages[0]!.bodyText}
            </Text>
          </View>
        ) : null}
      </GlassCard>

      {/* Messages Timeline */}
      <View style={styles.feedWrap}>
        {(ws?.messages ?? []).map((msg) => {
          const isMine = msg.senderUserId === user?.id;
          const imgAtt = msg.attachments.find((a) => a.kind === 'image');
          const voiceAtt = msg.attachments.find((a) => a.kind === 'voice_note');
          const docAtt = msg.attachments.find((a) => a.kind === 'document');
          const reactList = Object.entries(msg.reactions ?? {}).filter(([, arr]) => arr.length > 0);

          return (
            <Pressable
              key={msg.id}
              onLongPress={() => setSelectedMsgId(selectedMsgId === msg.id ? null : msg.id)}
              onPress={() => setSelectedMsgId(selectedMsgId === msg.id ? null : msg.id)}
            >
              <GlassCard
                goldBorder={msg.isPinned || isMine}
                style={[
                  styles.msgCard,
                  {
                    backgroundColor: isMine ? palette.burgundySoft : palette.surface,
                    alignSelf: isMine ? 'flex-end' : 'flex-start',
                    width: '92%',
                  },
                ]}
              >
                <View style={styles.msgHead}>
                  <Text style={[styles.sender, { color: palette.goldBright }]}>
                    {msg.senderName} ({msg.senderDesignation || msg.senderRole.toUpperCase()})
                  </Text>
                  <Text style={[styles.time, { color: palette.textSubtle }]}>
                    {new Date(msg.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    {msg.isEdited ? ' • edited' : ''}
                  </Text>
                </View>

                {msg.replyPreview ? (
                  <View style={[styles.replyBox, { borderLeftColor: palette.gold }]}>
                    <Text style={[styles.replySender, { color: palette.gold }]}>
                      {msg.replyPreview.senderName}
                    </Text>
                    <Text style={[styles.replySnippet, { color: palette.textMuted }]} numberOfLines={1}>
                      {msg.replyPreview.snippet}
                    </Text>
                  </View>
                ) : null}

                {imgAtt && authToken ? (
                  <Image
                    source={{
                      uri: `${resolveApiBaseUrl()}${imgAtt.mediaPath}`,
                      headers: { Authorization: `Bearer ${authToken}` },
                    }}
                    style={styles.msgImg}
                    resizeMode="cover"
                  />
                ) : null}

                {voiceAtt ? (
                  <VoiceNoteBadge
                    uri={voiceAtt.mediaPath}
                    authToken={authToken}
                    durationSec={voiceAtt.durationSec}
                  />
                ) : null}

                {docAtt ? (
                  <Pressable
                    onPress={() => Linking.openURL(`${resolveApiBaseUrl()}${docAtt.mediaPath}`)}
                    style={[styles.voicePill, { borderColor: palette.border }]}
                  >
                    <Ionicons name="document-attach-outline" size={18} color={palette.gold} />
                    <Text style={[styles.voiceText, { color: palette.text }]}>{docAtt.fileName}</Text>
                  </Pressable>
                ) : null}

                {msg.bodyText ? (
                  <Text style={[styles.body, { color: msg.isDeleted ? palette.textSubtle : palette.text }]}>
                    {msg.bodyText}
                  </Text>
                ) : null}

                {reactList.length > 0 ? (
                  <View style={styles.reactRow}>
                    {reactList.map(([emoji, arr]) => (
                      <Pressable
                        key={emoji}
                        onPress={() =>
                          ckcApi.patchConnectMessage(msg.id, { reactionEmoji: emoji }).then(() => wsQuery.refetch())
                        }
                        style={[styles.reactBadge, { borderColor: palette.border }]}
                      >
                        <Text style={{ color: palette.text, fontSize: 12 }}>
                          {emoji} {arr.length}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                {selectedMsgId === msg.id && !msg.isDeleted ? (
                  <View style={styles.msgActionBar}>
                    {REACTIONS.map((emoji) => (
                      <Pressable
                        key={emoji}
                        onPress={async () => {
                          await ckcApi.patchConnectMessage(msg.id, { reactionEmoji: emoji });
                          setSelectedMsgId(null);
                          wsQuery.refetch();
                        }}
                      >
                        <Text style={{ fontSize: 16 }}>{emoji}</Text>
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
                    >
                      <Text style={[styles.actLink, { color: palette.goldBright }]}>Reply</Text>
                    </Pressable>
                    <Pressable
                      onPress={async () => {
                        await ckcApi.patchConnectMessage(msg.id, { isPinned: !msg.isPinned });
                        setSelectedMsgId(null);
                        wsQuery.refetch();
                      }}
                    >
                      <Text style={[styles.actLink, { color: palette.info }]}>
                        {msg.isPinned ? 'Unpin' : 'Pin'}
                      </Text>
                    </Pressable>
                    {(isMine || user?.role === 'admin') && (
                      <>
                        <Pressable
                          onPress={() => {
                            setEditingMsgId(msg.id);
                            setComposerText(msg.bodyText);
                            setSelectedMsgId(null);
                          }}
                        >
                          <Text style={[styles.actLink, { color: palette.text }]}>Edit</Text>
                        </Pressable>
                        <Pressable
                          onPress={async () => {
                            await ckcApi.patchConnectMessage(msg.id, { isDeleted: true });
                            setSelectedMsgId(null);
                            wsQuery.refetch();
                          }}
                        >
                          <Text style={[styles.actLink, { color: palette.danger }]}>Delete</Text>
                        </Pressable>
                      </>
                    )}
                  </View>
                ) : null}
              </GlassCard>
            </Pressable>
          );
        })}
      </View>

      {ws?.typingUsers && ws.typingUsers.length > 0 ? (
        <Text style={[styles.typing, { color: palette.gold }]}>
          {ws.typingUsers.join(', ')} typing...
        </Text>
      ) : null}

      {/* Reply / Edit Strip + Composer */}
      <GlassCard goldBorder style={styles.composerCard}>
        {replyTo ? (
          <View style={styles.replyStrip}>
            <Text style={[styles.replySnippet, { color: palette.goldBright }]} numberOfLines={1}>
              Replying to {replyTo.senderName}: {replyTo.snippet}
            </Text>
            <Pressable onPress={() => setReplyTo(null)}>
              <Ionicons name="close-circle" size={18} color={palette.textMuted} />
            </Pressable>
          </View>
        ) : null}
        {editingMsgId ? (
          <View style={styles.replyStrip}>
            <Text style={[styles.replySnippet, { color: palette.warning }]}>Editing selected message...</Text>
            <Pressable
              onPress={() => {
                setEditingMsgId(null);
                setComposerText('');
              }}
            >
              <Ionicons name="close-circle" size={18} color={palette.textMuted} />
            </Pressable>
          </View>
        ) : null}

        <View style={styles.composerRow}>
          <Pressable onPress={() => handleSendPhoto(false)} style={styles.toolIcon}>
            <Ionicons name="image-outline" size={22} color={palette.goldBright} />
          </Pressable>
          <Pressable onPress={() => handleSendPhoto(true)} style={styles.toolIcon}>
            <Ionicons name="camera-outline" size={22} color={palette.goldBright} />
          </Pressable>
          <Pressable onPress={handleToggleVoiceNote} style={styles.toolIcon}>
            <Ionicons
              name={isRecording ? 'stop-circle' : 'mic-outline'}
              size={24}
              color={isRecording ? palette.danger : palette.goldBright}
            />
          </Pressable>
          <TextInput
            multiline
            placeholder={
              isRecording ? `Recording voice note (${recordingSec}s)... tap stop` : 'Message CKC staff group (@Name)...'
            }
            placeholderTextColor={palette.textSubtle}
            value={composerText}
            onChangeText={(v) => {
              setComposerText(v);
              if (v.length % 8 === 1) ckcApi.pingConnectTyping().catch(() => undefined);
            }}
            style={[
              styles.input,
              { color: palette.text, backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          />
          <SpringButton
            title={sending ? '...' : 'Send'}
            onPress={handleSendText}
            loading={sending}
            style={{ minWidth: 68 }}
          />
        </View>
      </GlassCard>

      {/* Staff Directory Modal */}
      <Modal visible={showDirectory} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <GlassCard goldBorder style={styles.modalBox}>
            <Text style={[styles.modalTitle, { color: palette.text }]}>
              Authorized Staff Directory ({ws?.staffDirectory.length ?? 0})
            </Text>
            <ScrollView style={{ maxHeight: 340 }}>
              {(ws?.staffDirectory ?? []).map((st) => (
                <Pressable
                  key={st.id}
                  onPress={() => {
                    setComposerText((prev) => `${prev}@${st.fullName.split(' ')[0]} `.trimStart());
                    setShowDirectory(false);
                  }}
                  style={[styles.dirRow, { borderBottomColor: palette.border }]}
                >
                  <Text style={[styles.sender, { color: palette.text }]}>{st.fullName}</Text>
                  <Text style={[styles.time, { color: palette.textMuted }]}>
                    {st.designation || st.role.toUpperCase()}
                    {st.department ? ` • ${st.department}` : ''} • Tap to @mention
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <SpringButton title="Close" variant="outline" onPress={() => setShowDirectory(false)} />
          </GlassCard>
        </View>
      </Modal>

      {/* Media Gallery & Call History Modal */}
      <Modal visible={showMediaGallery} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <GlassCard goldBorder style={styles.modalBox}>
            <Text style={[styles.modalTitle, { color: palette.text }]}>
              Shared Media &amp; Staff Call History
            </Text>
            <ScrollView style={{ maxHeight: 360 }}>
              <Text style={[styles.sender, { color: palette.goldBright, marginBottom: 6 }]}>
                Recent Calls ({ws?.callHistory.length ?? 0})
              </Text>
              {(ws?.callHistory ?? []).slice(0, 8).map((c) => (
                <Text key={c.id} style={[styles.time, { color: palette.textMuted, marginBottom: 4 }]}>
                  • {c.callType.toUpperCase()} by {c.startedByName} — {c.status.toUpperCase()} ({new Date(c.startedAt).toLocaleString()})
                </Text>
              ))}
              <Text style={[styles.sender, { color: palette.goldBright, marginTop: 12, marginBottom: 6 }]}>
                Shared Files &amp; Voice Notes ({ws?.sharedMedia.length ?? 0})
              </Text>
              {(ws?.sharedMedia ?? []).map((m) => (
                <Text key={m.id} style={[styles.time, { color: palette.text, marginBottom: 4 }]}>
                  • [{m.kind}] {m.fileName} — {m.senderName}
                </Text>
              ))}
            </ScrollView>
            <SpringButton title="Close" variant="outline" onPress={() => setShowMediaGallery(false)} />
          </GlassCard>
        </View>
      </Modal>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  topCard: { gap: 10 },
  topBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  iconChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: { fontSize: 11.5, fontWeight: '800' },
  searchInput: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, fontSize: 13 },
  callBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  callTitle: { fontSize: 11, fontWeight: '800', letterSpacing: 0.7 },
  callMeta: { fontSize: 12.5, fontWeight: '700' },
  pinBar: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 8, borderRadius: 10, borderWidth: 1 },
  pinText: { fontSize: 12, flex: 1 },
  feedWrap: { gap: 10 },
  msgCard: { gap: 6 },
  msgHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  sender: { fontSize: 12.5, fontWeight: '800' },
  time: { fontSize: 11 },
  replyBox: { borderLeftWidth: 3, paddingLeft: 8, paddingVertical: 2 },
  replySender: { fontSize: 11, fontWeight: '800' },
  replySnippet: { fontSize: 11.5 },
  msgImg: { width: '100%', height: 180, borderRadius: 12 },
  voicePill: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderRadius: 12, borderWidth: 1 },
  voiceText: { fontSize: 12.5, fontWeight: '700' },
  body: { fontSize: 14, lineHeight: 20 },
  reactRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  reactBadge: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  msgActionBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  actLink: { fontSize: 12, fontWeight: '800' },
  typing: { fontSize: 12, fontStyle: 'italic' },
  composerCard: { gap: 8 },
  replyStrip: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  composerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  toolIcon: { padding: 4 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
    maxHeight: 90,
    fontSize: 13.5,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.78)',
    padding: 18,
  },
  modalBox: { gap: 12 },
  modalTitle: { fontSize: 17, fontWeight: '800' },
  dirRow: { paddingVertical: 10, borderBottomWidth: 1, gap: 2 },
});
