import { Ionicons } from '@expo/vector-icons';
import { setAudioModeAsync } from 'expo-audio';
import { CameraView } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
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

export interface ActiveCallSession {
  id: string;
  roomName: string;
  callType: 'audio' | 'video';
  startedByName: string;
  startedByUserId?: string;
  isIncoming?: boolean;
  status?: string;
  participants: { userId: string; name: string; role: string }[];
  startedAt: string;
}

interface TeamConnectCallModalProps {
  visible: boolean;
  call: ActiveCallSession | null;
  currentUserName: string;
  onLeave: () => void;
  onEndForAll: (callId: string) => Promise<void>;
}

export function TeamConnectCallModal({
  visible,
  call,
  currentUserName,
  onLeave,
  onEndForAll,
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
  const answered = !call?.isIncoming || answeredCallId === call?.id;
  const callState = polledState ?? call?.status ?? (call?.isIncoming ? 'ringing' : 'initiated');

  // Poll call state & vibrate while ringing
  useEffect(() => {
    if (!visible || !call) return;
    const poll = setInterval(() => {
      ckcApi
        .pollConnectV2CallSignals(call.id)
        .then((res) => {
          const st = String((res.call as { status?: string } | null)?.status ?? '');
          if (st) setPolledState(st);
          if (['ended', 'declined', 'cancelled', 'missed', 'busy', 'failed'].includes(st)) {
            onLeave();
          }
        })
        .catch(() => undefined);
    }, 2500);
    return () => clearInterval(poll);
  }, [visible, call, onLeave]);

  useEffect(() => {
    if (!visible || !call || answered || !call.isIncoming) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
    const vib = setInterval(() => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined);
    }, 1800);
    return () => clearInterval(vib);
  }, [visible, call, answered]);

  useEffect(() => {
    if (!visible || !call) return;

    setAudioModeAsync({
      playsInSilentMode: true,
      allowsRecording: true,
      shouldPlayInBackground: false,
      interruptionMode: 'doNotMix',
    }).catch(() => undefined);

    const timer = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [visible, call]);

  if (!visible || !call) return null;

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const secs = String(elapsedSec % 60).padStart(2, '0');
  const participants = call.participants.length > 0
    ? call.participants
    : [{ userId: 'self', name: currentUserName, role: 'staff' }];

  const handleEnd = async () => {
    setEnding(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined);
    try {
      await onEndForAll(call.id);
    } finally {
      setEnding(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent>
      <LinearGradient
        colors={['#0B0C10', '#161822', '#0D0E12']}
        style={[styles.container, { paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 22) }]}
      >
        {/* Top Call Header */}
        <View style={styles.header}>
          <Pressable onPress={onLeave} style={styles.circleBtn}>
            <Ionicons name="chevron-down" size={20} color="#FFFFFF" />
          </Pressable>

          <View style={styles.headerCenter}>
            <View style={styles.liveRow}>
              <View style={styles.liveDot} />
              <Text style={styles.liveLabel}>
                {call.callType === 'video' ? 'CKC IN-APP VIDEO' : 'CKC IN-APP VOICE'}
              </Text>
            </View>
            <Text style={styles.roomTitle} numberOfLines={1}>
              {call.startedByName} • {mins}:{secs}
            </Text>
          </View>

          <Pressable
            onPress={() => setFacing((f) => (f === 'front' ? 'back' : 'front'))}
            style={styles.circleBtn}
          >
            <Ionicons name="camera-reverse-outline" size={20} color="#FFFFFF" />
          </Pressable>
        </View>

        {/* Main Video / Voice Stage */}
        <View style={styles.stage}>
          {cameraOn ? (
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
                      : 'CKC Connect Call'}
              </Text>
              <Text style={styles.audioSub}>
                {call.isIncoming && !answered
                  ? `${call.startedByName} is calling you`
                  : micMuted
                    ? 'Microphone muted'
                    : 'CKC internal staff audio channel'}
              </Text>
            </View>
          )}

          {/* Connected Officials Strip */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.participantsRow}
          >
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

        {/* Bottom Glass Controls */}
        {call.isIncoming && !answered ? (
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
  container: {
    flex: 1,
    paddingHorizontal: 18,
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  circleBtn: {
    width: 42,
    height: 42,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  liveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: '#EF4444',
  },
  liveLabel: {
    color: '#4ADE80',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  roomTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  stage: {
    flex: 1,
    justifyContent: 'center',
    gap: 16,
    paddingVertical: 16,
  },
  videoWrap: {
    flex: 1,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: '#1B1D24',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  cameraFeed: {
    flex: 1,
  },
  videoOverlayTag: {
    position: 'absolute',
    bottom: 14,
    left: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15, 16, 20, 0.78)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  onlineDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: '#4ADE80',
  },
  overlayName: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  audioStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  avatarRing: {
    width: 132,
    height: 132,
    borderRadius: 999,
    backgroundColor: 'rgba(74, 222, 128, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(74, 222, 128, 0.35)',
  },
  avatarCircle: {
    width: 96,
    height: 96,
    borderRadius: 999,
    backgroundColor: '#252730',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '800',
  },
  audioTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
  },
  audioSub: {
    color: '#9CA3AF',
    fontSize: 13,
  },
  participantsRow: {
    gap: 10,
    paddingVertical: 4,
  },
  participantChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
  },
  pAvatar: {
    width: 34,
    height: 34,
    borderRadius: 999,
    backgroundColor: '#2C2E38',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pInitial: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  pDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 9,
    height: 9,
    borderRadius: 999,
    backgroundColor: '#4ADE80',
    borderWidth: 1.5,
    borderColor: '#161822',
  },
  pName: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
    maxWidth: 110,
  },
  pRole: {
    color: '#9CA3AF',
    fontSize: 10,
    fontWeight: '700',
  },
  controlsDock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: 'rgba(32, 34, 41, 0.92)',
    borderRadius: 28,
    paddingVertical: 14,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  controlBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 18,
  },
  controlBtnActive: {
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  endBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#EF4444',
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 20,
  },
  controlLabel: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
});
