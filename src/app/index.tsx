import { LinearGradient } from 'expo-linear-gradient';
import { Redirect } from 'expo-router';
import React, { useEffect } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { isStaffUser } from '@/permissions/rbac';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';

const CKC_LOGO = require('../../assets/branding/ckc-logo.jpg');

export default function IndexGate() {
  const { palette } = useTheme();
  const isBootstrapping = useAuthStore((s) => s.isBootstrapping);
  const hasSeenOnboarding = useAuthStore((s) => s.hasSeenOnboarding);
  const isGuestMode = useAuthStore((s) => s.isGuestMode);
  const user = useAuthStore((s) => s.user);
  const workspaceMode = useAuthStore((s) => s.workspaceMode);

  const reducedMotion = useReducedMotion();
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (reducedMotion) return;
    pulse.value = withRepeat(withTiming(1.045, { duration: 1100 }), -1, true);
  }, [pulse, reducedMotion]);

  const logoAnim = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  if (isBootstrapping) {
    return (
      <LinearGradient colors={palette.heroGradient} style={styles.splash}>
        <Animated.View
          style={[
            styles.logoHalo,
            { borderColor: palette.borderGold, backgroundColor: '#000000' },
            logoAnim,
          ]}
        >
          <Image source={CKC_LOGO} style={styles.logo} resizeMode="contain" />
        </Animated.View>
        <View style={styles.brandBlock}>
          <Text style={[styles.title, { color: palette.text }]}>CHESS KNIGHT CLUB</Text>
          <Text style={[styles.tagline, { color: palette.gold }]}>
            THINK. COMPETE. CONQUER.
          </Text>
        </View>
      </LinearGradient>
    );
  }

  if (user) {
    if (workspaceMode === 'staff' && isStaffUser(user)) {
      return <Redirect href="/(staff)" />;
    }
    return <Redirect href="/(player)" />;
  }

  if (isGuestMode) {
    return <Redirect href="/(public)" />;
  }

  if (!hasSeenOnboarding) {
    return <Redirect href="/onboarding" />;
  }

  return <Redirect href="/auth/welcome" />;
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 20,
  },
  logoHalo: {
    width: 112,
    height: 112,
    borderRadius: 28,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logo: {
    width: 100,
    height: 100,
  },
  brandBlock: {
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 2,
  },
  tagline: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 2.5,
  },
});
