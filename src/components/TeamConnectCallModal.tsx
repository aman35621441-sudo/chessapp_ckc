import { Ionicons } from '@expo/vector-icons';
import { setAudioModeAsync } from 'expo-audio';
import { CameraView } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ckcApi } from '@/services/apiClient';
import { getInitials } from '@/utils/format';

// Safe lazy load of react-native-webrtc (requires native dev build / APK; falls back cleanly in Expo Go)
type WebRtcModule = typeof import('react-native-webrtc');
let webrtcMod: WebRtcModule | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  webrtcMod = require('react-native-webrtc') as WebRtcModule;
} catch {
  webrtcMod = null;
}

export interface ActiveCallSession {
  id: string;
  roomName: string;
  callType: 'audio' | 'video';
  startedByName: string;
  startedByUserId?: string;
  isIncoming?: boolean;
  status?: string;
  iceServers?: { urls: string | string[] }[];
  participants: { userId: string; name: string; role: string }[];
  startedAt: string;
}

interface TeamConnectCallModalProps {
  visible: boolean;
  call: ActiveCallSession | null;
  currentUserName: string;
  onLeave: () => void;
  onEndForAll: (callId: string) => Promise<void>;
  onDeclineWithMessage?: (call: ActiveCallSession, reason: string) => Promise<void>;
}

export function TeamConnectCallModal({
  visible,
  call,
  currentUserName,
  onLeave,
  onEndForAll,
  onDeclineWithMessage,
}: TeamConnectCallModalProps) {
  const insets = useSafeAreaInsets();
  const [micMuted, setMicMuted] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [cameraOn, setCameraOn] = useState(call?.callType === 'video');
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [ending, setEnding] = useState(false);
  const [answeredCallId, setAnsweredCallId] = useState<string | null>(null);
  const [polledState, setPolledState] = useState<string | null>(null);
  const [localStreamUrl, setLocalStreamUrl] = useState<string | null>(null);
  const [remoteStreamUrl, setRemoteStreamUrl] = useState<string | null>(null);

  const pcRef = useRef<InstanceType<WebRtcModule['RTCPeerConnection']> | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const lastSignalIdRef = useRef(0);
  const offerSentRef = useRef(false);

  const answered = !call?.isIncoming || answeredCallId === call?.id;
  const callState = polledState ?? call?.status ?? (call?.isIncoming ? 'ringing' : 'initiated');

  // Cleanup WebRTC resources helper
  const cleanupRtc = () => {
    try {
      const tracks = (localStreamRef.current as unknown as { getTracks?: () => { stop: () => void }[] } | null)?.getTracks?.() ?? [];
      for (const t of tracks) t.stop();
    } catch {}
    localStreamRef.current = null;
    try {
      pcRef.current?.close();
    } catch {}
    pcRef.current = null;
    setLocalStreamUrl(null);
    setRemoteStreamUrl(null);
    lastSignalIdRef.current = 0;
    offerSentRef.current = false;
  };

  // Start WebRTC PeerConnection when call is active & answered
  useEffect(() => {
    if (!visible || !call || !answered || !webrtcMod) return;
    let cancelled = false;

    const startRtc = async () => {
      try {
        await setAudioModeAsync({
          playsInSilentMode: true,
          allowsRecording: true,
          shouldPlayInBackground: false,
          interruptionMode: 'doNotMix',
        });

        const { RTCPeerConnection, mediaDevices } = webrtcMod!;
        const iceServers = call.iceServers?.length
          ? call.iceServers
          : [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
        const pc = new RTCPeerConnection({ iceServers });
        pcRef.current = pc;

        const stream = await mediaDevices.getUserMedia({
          audio: true,
          video: call.callType === 'video' ? { facingMode: facing === 'front' ? 'user' : 'environment' } : false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream as unknown as MediaStream;
        setLocalStreamUrl((stream as unknown as { toURL?: () => string }).toURL?.() ?? null);
        stream.getTracks().forEach((track) => {
          pc.addTrack(track, stream);
        });

        const pcEvents = pc as unknown as {
          onicecandidate: ((ev: { candidate: unknown }) => void) | null;
          ontrack: ((ev: { streams?: { toURL?: () => string }[] }) => void) | null;
          onconnectionstatechange: (() => void) | null;
          connectionState?: string;
        };

        pcEvents.onicecandidate = (ev) => {
          if (ev.candidate) {
            ckcApi
              .signalConnectV2Call(call.id, {
                signalType: 'ice',
                payload: { candidate: ev.candidate },
              })
              .catch(() => undefined);
          }
        };

        pcEvents.ontrack = (ev) => {
          const remote = ev.streams?.[0];
          const url = remote?.toURL?.() ?? null;
          if (url) setRemoteStreamUrl(url);
        };

        pcEvents.onconnectionstatechange = () => {
          if (pcEvents.connectionState === 'connected') {
            setPolledState('connected');
          } else if (pcEvents.connectionState === 'disconnected') {
            setPolledState('reconnecting');
          }
        };

        if (!call.isIncoming && !offerSentRef.current) {
          offerSentRef.current = true;
          const offer = await pc.createOffer({});
          await pc.setLocalDescription(offer);
          await ckcApi.signalConnectV2Call(call.id, {
            signalType: 'offer',
            payload: { sdp: offer },
          });
        }
      } catch {
        // Native WebRTC unavailable or permission declined; keeps UI controls safe
      }
    };

    void startRtc();
    return () => {
      cancelled = true;
      cleanupRtc();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, call?.id, answered]);

  // Poll call state + SDP/ICE signals every 2 seconds
  useEffect(() => {
    if (!visible || !call) return;
    const poll = setInterval(() => {
      ckcApi
        .pollConnectV2CallSignals(call.id, lastSignalIdRef.current)
        .then(async (res) => {
          const st = String((res.call as { status?: string } | null)?.status ?? '');
          if (st) setPolledState(st);
          if (['ended', 'declined', 'cancelled', 'missed', 'busy', 'failed'].includes(st)) {
            cleanupRtc();
            onLeave();
            return;
          }

          const pc = pcRef.current;
          if (!pc || !webrtcMod) return;
          const { RTCSessionDescription, RTCIceCandidate } = webrtcMod;
          for (const sig of res.signals) {
            const sigId = Number(sig.id ?? 0);
            if (sigId > lastSignalIdRef.current) lastSignalIdRef.current = sigId;
            const sigType = String(sig.signal_type ?? '');
            const payload = (sig.payload_json ?? {}) as { sdp?: { type: string; sdp: string }; candidate?: unknown };
            try {
              if (sigType === 'offer' && payload.sdp) {
                await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);
                await ckcApi.signalConnectV2Call(call.id, {
                  signalType: 'answer',
                  payload: { sdp: answer },
                });
              } else if (sigType === 'answer' && payload.sdp) {
                await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
              } else if (sigType === 'ice' && payload.candidate) {
                await pc.addIceCandidate(new RTCIceCandidate(payload.candidate as never));
              }
            } catch {}
          }
        })
        .catch(() => undefined);
    }, 2000);
    return () => clearInterval(poll);
  }, [visible, call, onLeave]);

  // Vibrate while incoming call is ringing
  useEffect(() => {
    if (!visible || !call || answered || !call.isIncoming) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
    const vib = setInterval(() => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined);
    }, 1800);
    return () => clearInterval(vib);
  }, [visible, call, answered]);

  // Call duration timer
  useEffect(() => {
    if (!visible || !call || !answered) return;
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => {
      clearInterval(t);
      setElapsedSec(0);
    };
  }, [visible, call, answered]);

  // Apply mic mute & camera enabled state to WebRTC tracks
  useEffect(() => {
    const stream = localStreamRef.current as unknown as {
      getAudioTracks?: () => { enabled: boolean }[];
      getVideoTracks?: () => { enabled: boolean }[];
    } | null;
    if (!stream) return;
    stream.getAudioTracks?.().forEach((t) => {
      t.enabled = !micMuted;
    });
    stream.getVideoTracks?.().forEach((t) => {
      t.enabled = cameraOn;
    });
  }, [micMuted, cameraOn]);

  if (!call) return null;

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const secs = String(elapsedSec % 60).padStart(2, '0');
  const participants = call.participants?.length
    ? call.participants
    : [{ userId: 'me', name: currentUserName, role: 'staff' }];

  const RtcViewComp = webrtcMod?.RTCView;

  const handleEnd = async () => {
    setEnding(true);
    try {
      cleanupRtc();
      await onEndForAll(call.id);
    } finally {
      setEnding(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onLeave}>
      <LinearGradient
        colors={['#171717', '#241819', '#121110']}
        style={[styles.container, { paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 20) }]}
      >
        {/* Top Bar */}
        <View style={styles.header}>
          <Pressable
            onPress={() => {
              cleanupRtc();
              onLeave();
            }}
            style={styles.circleBtn}
          >
            <Ionicons name="chevron-down" size={22} color="#FFFFFF" />
          </Pressable>

          <View style={styles.headerCenter}>
            <View style={styles.liveRow}>
              <View style={styles.liveDot} />
              <Text style={styles.liveLabel}>
                {call.callType === 'video' ? 'CKC VIDEO CALL' : 'CKC VOICE CALL'}
              </Text>
            </View>
            <Text style={styles.roomTitle} numberOfLines={1}>
              {call.startedByName} • {mins}:{secs}
            </Text>
          </View>

          <Pressable
            onPress={() => {
              setFacing((f) => (f === 'front' ? 'back' : 'front'));
              const vTrack = (
                localStreamRef.current as unknown as {
                  getVideoTracks?: () => { _switchCamera?: () => void }[];
                } | null
              )?.getVideoTracks?.()[0];
              vTrack?._switchCamera?.();
            }}
            style={styles.circleBtn}
          >
            <Ionicons name="camera-reverse-outline" size={20} color="#FFFFFF" />
          </Pressable>
        </View>

        {/* Stage */}
        <View style={styles.stage}>
          {cameraOn && RtcViewComp && (remoteStreamUrl || localStreamUrl) ? (
            <View style={styles.videoWrap}>
              <RtcViewComp
                streamURL={remoteStreamUrl || localStreamUrl || ''}
                style={styles.cameraFeed}
                objectFit="cover"
                mirror={!remoteStreamUrl && facing === 'front'}
              />
              {remoteStreamUrl && localStreamUrl && (
                <View style={styles.pipWrap}>
                  <RtcViewComp
                    streamURL={localStreamUrl}
                    style={styles.cameraFeed}
                    objectFit="cover"
                    mirror={facing === 'front'}
                    zOrder={1}
                  />
                </View>
              )}
              <View style={styles.videoOverlayTag}>
                <View style={styles.onlineDot} />
                <Text style={styles.overlayName}>
                  {remoteStreamUrl ? call.startedByName : `${currentUserName} (Connecting...)`}
                </Text>
              </View>
            </View>
          ) : cameraOn ? (
            <View style={styles.videoWrap}>
              <CameraView style={styles.cameraFeed} facing={facing} />
              <View style={styles.videoOverlayTag}>
                <View style={styles.onlineDot} />
                <Text style={styles.overlayName}>
                  {currentUserName} {micMuted ? '(Muted)' : ''}
                </Text>
              </View>
            </View>
          ) : (
            <View style={styles.audioStage}>
              <View style={styles.avatarRing}>
                <View style={styles.avatarCircle}>
                  <Text style={styles.avatarText}>{getInitials(call.startedByName)}</Text>
                </View>
              </View>
              <Text style={styles.audioTitle}>
                {call.isIncoming && !answered
                  ? `Incoming ${call.callType === 'video' ? 'Video' : 'Voice'} Call`
                  : callState === 'ringing'
                    ? 'Ringing...'
                    : callState === 'initiated' || callState === 'connecting'
                      ? 'Connecting...'
                      : callState === 'reconnecting'
                        ? 'Reconnecting...'
                        : 'CKC Connect Call'}
              </Text>
              <Text style={styles.audioSub}>
                {call.isIncoming && !answered
                  ? `${call.startedByName} is calling you`
                  : micMuted
                    ? 'Microphone muted'
                    : webrtcMod
                      ? 'WebRTC audio channel active'
                      : 'Signaling active (WebRTC native module requires APK/dev build)'}
              </Text>
            </View>
          )}

          {/* Participants Strip */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.participantsRow}>
            {participants.map((p) => (
              <View key={p.userId} style={styles.participantChip}>
                <View style={styles.pAvatar}>
                  <Text style={styles.pInitial}>{getInitials(p.name)}</Text>
                  <View style={styles.pDot} />
                </View>
                <View>
                  <Text style={styles.pName} numberOfLines={1}>{p.name}</Text>
                  <Text style={styles.pRole}>{p.role.toUpperCase()}</Text>
                </View>
              </View>
            ))}
          </ScrollView>
        </View>

        {/* Controls */}
        {call.isIncoming && !answered ? (
          <View style={{ gap: 12 }}>
            {onDeclineWithMessage && (
              <View style={styles.quickReplyRow}>
                {['In a tournament round, will call back', 'Busy right now, text me'].map((msg) => (
                  <Pressable
                    key={msg}
                    onPress={async () => {
                      await ckcApi.signalConnectV2Call(call.id, { signalType: 'state', status: 'declined' }).catch(() => undefined);
                      await onDeclineWithMessage(call, msg);
                      onLeave();
                    }}
                    style={styles.quickReplyPill}
                  >
                    <Text style={styles.quickReplyText}>{msg}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            <View style={styles.controlsDock}>
              <Pressable
                onPress={async () => {
                  await ckcApi.signalConnectV2Call(call.id, { signalType: 'state', status: 'declined' }).catch(() => undefined);
                  onLeave();
                }}
                style={styles.endBtn}
              >
                <Ionicons name="close" size={24} color="#FFFFFF" />
                <Text style={styles.controlLabel}>Decline</Text>
              </Pressable>
              <Pressable
                onPress={async () => {
                  setAnsweredCallId(call.id);
                  setPolledState('connected');
                  await ckcApi.signalConnectV2Call(call.id, { signalType: 'state', status: 'connected' }).catch(() => undefined);
                }}
                style={[styles.endBtn, { backgroundColor: '#16A34A' }]}
              >
                <Ionicons name="call" size={24} color="#FFFFFF" />
                <Text style={styles.controlLabel}>Accept</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.controlsDock}>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => undefined);
                setMicMuted((m) => !m);
              }}
              style={[styles.controlBtn, micMuted && styles.controlBtnActive]}
            >
              <Ionicons name={micMuted ? 'mic-off' : 'mic'} size={22} color="#FFFFFF" />
              <Text style={styles.controlLabel}>{micMuted ? 'Unmute' : 'Mute'}</Text>
            </Pressable>

            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => undefined);
                setCameraOn((c) => !c);
              }}
              style={[styles.controlBtn, cameraOn && styles.controlBtnActive]}
            >
              <Ionicons name={cameraOn ? 'videocam' : 'videocam-off'} size={22} color="#FFFFFF" />
              <Text style={styles.controlLabel}>{cameraOn ? 'Cam On' : 'Cam Off'}</Text>
            </Pressable>

            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => undefined);
                setSpeakerOn((s) => !s);
              }}
              style={[styles.controlBtn, speakerOn && styles.controlBtnActive]}
            >
              <Ionicons name={speakerOn ? 'volume-high' : 'volume-medium'} size={22} color="#FFFFFF" />
              <Text style={styles.controlLabel}>{speakerOn ? 'Speaker' : 'Earpiece'}</Text>
            </Pressable>

            <Pressable
              disabled={ending}
              onPress={handleEnd}
              style={[styles.endBtn, ending && { opacity: 0.6 }]}
            >
              <Ionicons name="call" size={22} color="#FFFFFF" style={{ transform: [{ rotate: '135deg' }] }} />
              <Text style={styles.controlLabel}>End</Text>
            </Pressable>
          </View>
        )}
      </LinearGradient>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 18, justifyContent: 'space-between' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  circleBtn: {
    width: 42,
    height: 42,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: { flex: 1, alignItems: 'center', gap: 3 },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveDot: { width: 8, height: 8, borderRadius: 999, backgroundColor: '#C8A45D' },
  liveLabel: { color: '#C8A45D', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  roomTitle: { color: '#F5EFE3', fontSize: 15, fontWeight: '700' },
  stage: { flex: 1, justifyContent: 'center', gap: 16, paddingVertical: 16 },
  videoWrap: {
    flex: 1,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: '#1B1D24',
    borderWidth: 1,
    borderColor: 'rgba(200,164,93,0.25)',
  },
  cameraFeed: { flex: 1 },
  pipWrap: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 100,
    height: 145,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#C8A45D',
    backgroundColor: '#000',
  },
  videoOverlayTag: {
    position: 'absolute',
    bottom: 14,
    left: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(23, 23, 23, 0.8)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  onlineDot: { width: 8, height: 8, borderRadius: 999, backgroundColor: '#4ADE80' },
  overlayName: { color: '#F5EFE3', fontSize: 12.5, fontWeight: '700' },
  audioStage: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  avatarRing: {
    width: 132,
    height: 132,
    borderRadius: 999,
    backgroundColor: 'rgba(200, 164, 93, 0.14)',
    borderWidth: 1.5,
    borderColor: 'rgba(200, 164, 93, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCircle: {
    width: 96,
    height: 96,
    borderRadius: 999,
    backgroundColor: '#722F37',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#F5EFE3', fontSize: 32, fontWeight: '800' },
  audioTitle: { color: '#F5EFE3', fontSize: 20, fontWeight: '800' },
  audioSub: { color: '#C9C2B6', fontSize: 13, textAlign: 'center', paddingHorizontal: 20 },
  participantsRow: { gap: 10, paddingHorizontal: 2 },
  participantChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(200,164,93,0.18)',
  },
  pAvatar: {
    width: 34,
    height: 34,
    borderRadius: 999,
    backgroundColor: '#722F37',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pInitial: { color: '#F5EFE3', fontSize: 12, fontWeight: '800' },
  pDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 10,
    height: 10,
    borderRadius: 999,
    backgroundColor: '#4ADE80',
    borderWidth: 2,
    borderColor: '#171717',
  },
  pName: { color: '#F5EFE3', fontSize: 12.5, fontWeight: '700', maxWidth: 120 },
  pRole: { color: '#C8A45D', fontSize: 10, fontWeight: '700' },
  quickReplyRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  quickReplyPill: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderColor: 'rgba(200,164,93,0.35)',
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  quickReplyText: { color: '#F5EFE3', fontSize: 11, fontWeight: '600' },
  controlsDock: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    padding: 12,
    borderRadius: 28,
    backgroundColor: 'rgba(23, 23, 23, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(200, 164, 93, 0.22)',
  },
  controlBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 12,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  controlBtnActive: {
    backgroundColor: 'rgba(200, 164, 93, 0.24)',
    borderWidth: 1,
    borderColor: 'rgba(200, 164, 93, 0.5)',
  },
  endBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 12,
    borderRadius: 20,
    backgroundColor: '#DC2626',
  },
  controlLabel: { color: '#F5EFE3', fontSize: 11, fontWeight: '700' },
});
