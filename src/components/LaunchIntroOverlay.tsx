import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '@/theme/ThemeProvider';

export const STARTUP_SOUND_PREF_KEY = 'ckc.startup_sound_enabled.v1';

const CKC_LOGO = require('../../assets/branding/ckc-logo.jpg');
const LAUNCH_SOUND = require('../../assets/sounds/ckc-launch.wav');

interface LaunchIntroOverlayProps {
  readyToDismiss: boolean;
  onFinish: () => void;
}

const CHESS_TILES = Array.from({ length: 24 }, (_, idx) => idx);

export function LaunchIntroOverlay({
  readyToDismiss,
  onFinish,
}: LaunchIntroOverlayProps) {
  const { palette, isDark } = useTheme();
  const reducedMotion = useReducedMotion();
  const overlayOpacity = useSharedValue(1);
  const logoScale = useSharedValue(reducedMotion ? 1 : 0.84);
  const logoOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const textOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const glowScale = useSharedValue(0.8);

  useEffect(() => {
    let active = true;
    let player: AudioPlayer | null = null;

    (async () => {
      try {
        const pref = await AsyncStorage.getItem(STARTUP_SOUND_PREF_KEY);
        if (!active || pref === 'false') return;

        await setAudioModeAsync({
          playsInSilentMode: false,
          shouldPlayInBackground: false,
          interruptionMode: 'duckOthers',
        });

        player = createAudioPlayer(LAUNCH_SOUND);
        player.volume = 0.45;
        player.play();
      } catch {
        // Ignore audio errors on muted/restricted devices so startup never fails.
      }
    })();

    return () => {
      active = false;
      if (player) {
        try {
          player.remove();
        } catch {
          // Ignore disposal errors.
        }
      }
    };
  }, []);

  useEffect(() => {
    if (!reducedMotion) {
      logoOpacity.set(withTiming(1, { duration: 550 }));
      logoScale.set(withTiming(1, { duration: 750 }));
      glowScale.set(
        withSequence(
          withTiming(1.18, { duration: 900 }),
          withTiming(1, { duration: 800 }),
        ),
      );
      textOpacity.set(withDelay(280, withTiming(1, { duration: 550 })));
    }
  }, [glowScale, logoOpacity, logoScale, reducedMotion, textOpacity]);

  useEffect(() => {
    if (!readyToDismiss) return;
    const minHoldMs = reducedMotion ? 700 : 1750;
    const timer = setTimeout(() => {
      overlayOpacity.set(
        withTiming(0, { duration: 360 }, (finished) => {
          if (finished) {
            runOnJS(onFinish)();
          }
        }),
      );
    }, minHoldMs);
    return () => clearTimeout(timer);
  }, [onFinish, overlayOpacity, readyToDismiss, reducedMotion]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  const logoWrapStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.value,
    transform: [{ scale: logoScale.value }],
  }));

  const glowStyle = useAnimatedStyle(() => ({
    transform: [{ scale: glowScale.value }],
  }));

  const brandTextStyle = useAnimatedStyle(() => ({
    opacity: textOpacity.value,
  }));

  return (
    <Animated.View style={[styles.overlay, containerStyle]}>
      <LinearGradient
        colors={isDark ? ['#09090B', '#14100E', '#09090B'] : ['#F0F0EE', '#FFF0E7', '#F0F0EE']}
        style={StyleSheet.absoluteFill}
      />

      {/* Subtle chessboard-inspired background motif */}
      <View pointerEvents="none" style={styles.chessGrid}>
        {CHESS_TILES.map((idx) => {
          const row = Math.floor(idx / 4);
          const col = idx % 4;
          const isGoldSquare = (row + col) % 2 === 0;
          return (
            <View
              key={idx}
              style={[
                styles.chessTile,
                {
                  backgroundColor: isGoldSquare
                    ? isDark
                      ? 'rgba(200, 164, 93, 0.03)'
                      : 'rgba(244, 104, 43, 0.04)'
                    : 'transparent',
                },
              ]}
            />
          );
        })}
      </View>

      {/* Soft ambient halo */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.goldGlow,
          glowStyle,
          !isDark && { backgroundColor: 'rgba(244, 104, 43, 0.12)' },
        ]}
      />

      <Animated.View style={[styles.logoBox, logoWrapStyle]}>
        <Image source={CKC_LOGO} style={styles.logo} resizeMode="contain" />
      </Animated.View>

      <Animated.View style={[styles.brandBlock, brandTextStyle]}>
        <Text style={[styles.title, { color: palette.text }]}>CHESS KNIGHT CLUB</Text>
        <Text style={[styles.tagline, { color: palette.gold }]}>THINK. COMPETE. CONQUER.</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 9999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#09090B',
    paddingHorizontal: 28,
    gap: 24,
  },
  chessGrid: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    opacity: 0.7,
  },
  chessTile: {
    width: '25%',
    height: '16.66%',
    borderWidth: 0.5,
    borderColor: 'rgba(200, 164, 93, 0.04)',
  },
  goldGlow: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: 'rgba(200, 164, 93, 0.14)',
  },
  logoBox: {
    width: 124,
    height: 124,
    borderRadius: 30,
    borderWidth: 1.5,
    borderColor: 'rgba(200, 164, 93, 0.45)',
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: '#C8A45D',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 12,
  },
  logo: {
    width: 110,
    height: 110,
  },
  brandBlock: {
    alignItems: 'center',
    gap: 8,
  },
  title: {
    color: '#F5EFE3',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 2.4,
    textAlign: 'center',
  },
  tagline: {
    color: '#C8A45D',
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 3,
    textAlign: 'center',
  },
});
