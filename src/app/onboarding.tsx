import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import {
  Dimensions,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassCard } from '@/components/GlassCard';
import { SpringButton } from '@/components/SpringButton';
import { requestCkcPermission } from '@/services/permissions';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';

const CKC_LOGO = require('../../assets/branding/ckc-logo.jpg');
const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface OnboardingSlide {
  key: string;
  badge: string;
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  highlight: string;
}

const SLIDES: OnboardingSlide[] = [
  {
    key: 'club',
    badge: 'OFFICIAL CLUB PLATFORM',
    title: 'Welcome to Chess Knight Club',
    description:
      'Founded by Aman Kumar to cultivate disciplined championship chess across districts, academies, and competitive arenas.',
    icon: 'shield-checkmark-outline',
    highlight: 'THINK. COMPETE. CONQUER.',
  },
  {
    key: 'wallet',
    badge: 'PLAYER IDENTITY & ENTRY PASSES',
    title: 'Your Permanent CKC Player ID & QR Wallet',
    description:
      'Carry your verified CKC Player Card, tournament entry passes, receipts, and official A4 certificates offline at the venue desk.',
    icon: 'qr-code-outline',
    highlight: 'Fast Gate Check-In With Zero Paperwork',
  },
  {
    key: 'live',
    badge: 'TOURNAMENT CENTRE',
    title: 'Live Pairings, Boards & Standings',
    description:
      'Follow your board number, piece color, round schedule, tiebreaks, and official results synced directly with the arbiter desk.',
    icon: 'trophy-outline',
    highlight: 'Published Rounds Highlight Your Next Match',
  },
  {
    key: 'academy',
    badge: 'TRAINING & RANKINGS',
    title: 'CKC Academy, Daily Tactics & Club Leaderboard',
    description:
      'Solve daily puzzles, enroll in structured coaching cohorts, connect your Lichess handle, and track official CKC rankings.',
    icon: 'school-outline',
    highlight: 'Built For Rising Competitors',
  },
  {
    key: 'staff',
    badge: 'TOURNAMENT OPERATIONS',
    title: 'Dedicated Staff Desk, QR Scanner & Round Manager',
    description:
      'Authorized officials and arbiters switch seamlessly between Player and Staff workspaces for gate check-in, pairings, and live scoring.',
    icon: 'scan-outline',
    highlight: 'Role-Gated Native Tournament Control',
  },
  {
    key: 'permissions',
    badge: 'PRIVACY & DEVICE PERMISSIONS',
    title: 'Notifications, Camera & Microphone',
    description:
      'Notifications alert you for round pairings, seating tables, payments, and results. Camera (QR scans, profile photo) and Microphone (staff voice notes/calls) are only requested when you use those tools.',
    icon: 'lock-open-outline',
    highlight: 'Optional Permissions Never Block Core Features',
  },
];

export default function OnboardingScreen() {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const completeOnboarding = useAuthStore((s) => s.completeOnboarding);

  const listRef = useRef<FlatList<OnboardingSlide>>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [permState, setPermState] = useState<string | null>(null);

  const handleFinish = async () => {
    await requestCkcPermission('notifications').catch(() => undefined);
    await completeOnboarding();
    router.replace('/auth/welcome');
  };

  const handleNext = async () => {
    if (activeIndex < SLIDES.length - 1) {
      listRef.current?.scrollToIndex({ index: activeIndex + 1, animated: true });
    } else {
      await handleFinish();
    }
  };

  return (
    <LinearGradient colors={palette.heroGradient} style={styles.container}>
      <View
        style={[
          styles.topBar,
          { paddingTop: insets.top + 12 },
        ]}
      >
        <View style={styles.brandMini}>
          <View style={[styles.logoBox, { borderColor: palette.borderGold }]}>
            <Image source={CKC_LOGO} style={styles.logoMini} resizeMode="contain" />
          </View>
          <Text style={[styles.brandMiniText, { color: palette.text }]}>CKC</Text>
        </View>
        <Pressable onPress={handleFinish} style={styles.skipBtn}>
          <Text style={[styles.skipText, { color: palette.gold }]}>Skip</Text>
        </Pressable>
      </View>

      <FlatList
        ref={listRef}
        data={SLIDES}
        keyExtractor={(item) => item.key}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(event) => {
          const offsetX = event.nativeEvent.contentOffset.x;
          const nextIdx = Math.max(
            0,
            Math.min(SLIDES.length - 1, Math.round(offsetX / SCREEN_WIDTH)),
          );
          setActiveIndex(nextIdx);
        }}
        renderItem={({ item }) => (
          <View style={[styles.slideWrap, { width: SCREEN_WIDTH }]}>
            <GlassCard goldBorder style={styles.slideCard}>
              <View
                style={[
                  styles.iconCircle,
                  {
                    backgroundColor: palette.goldSoft,
                    borderColor: palette.borderGold,
                  },
                ]}
              >
                <Ionicons name={item.icon} size={40} color={palette.goldBright} />
              </View>
              <Text style={[styles.badge, { color: palette.gold }]}>{item.badge}</Text>
              <Text style={[styles.title, { color: palette.text }]}>{item.title}</Text>
              <Text style={[styles.desc, { color: palette.textMuted }]}>
                {item.description}
              </Text>
              <View
                style={[
                  styles.highlightBox,
                  {
                    backgroundColor: palette.burgundySoft,
                    borderColor: `${palette.burgundy}88`,
                  },
                ]}
              >
                <Text style={[styles.highlightText, { color: palette.ivory }]}>
                  {item.highlight}
                </Text>
              </View>
              {item.key === 'permissions' ? (
                <SpringButton
                  title={
                    permState === 'granted'
                      ? 'Notifications Allowed'
                      : 'Allow Tournament Notifications'
                  }
                  variant="outline"
                  onPress={async () => {
                    const next = await requestCkcPermission('notifications');
                    setPermState(next);
                  }}
                />
              ) : null}
            </GlassCard>
          </View>
        )}
      />

      <View
        style={[
          styles.footer,
          { paddingBottom: Math.max(insets.bottom, 16) + 12 },
        ]}
      >
        <View style={styles.dots}>
          {SLIDES.map((s, idx) => (
            <View
              key={s.key}
              style={[
                styles.dot,
                {
                  width: idx === activeIndex ? 24 : 8,
                  backgroundColor:
                    idx === activeIndex ? palette.gold : palette.surfaceHighlight,
                },
              ]}
            />
          ))}
        </View>
        <SpringButton
          title={
            activeIndex === SLIDES.length - 1
              ? 'Allow Notifications & Enter'
              : 'Continue'
          }
          onPress={handleNext}
        />
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 8,
  },
  brandMini: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logoBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    backgroundColor: '#000000',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoMini: {
    width: 32,
    height: 32,
  },
  brandMiniText: {
    fontWeight: '800',
    fontSize: 16,
    letterSpacing: 1.4,
  },
  skipBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  skipText: {
    fontSize: 14,
    fontWeight: '700',
  },
  slideWrap: {
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  slideCard: {
    gap: 14,
    paddingVertical: 28,
    paddingHorizontal: 22,
  },
  iconCircle: {
    width: 78,
    height: 78,
    borderRadius: 24,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  badge: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.6,
  },
  title: {
    fontSize: 25,
    fontWeight: '800',
    lineHeight: 31,
  },
  desc: {
    fontSize: 15,
    lineHeight: 22,
  },
  highlightBox: {
    marginTop: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  highlightText: {
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  footer: {
    paddingHorizontal: 20,
    gap: 18,
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  dot: {
    height: 8,
    borderRadius: 99,
  },
});
