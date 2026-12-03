import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';

interface ScreenShellProps {
  title?: string;
  subtitle?: string;
  showBack?: boolean;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  bottomPadding?: number;
}

export function ScreenShell({
  title,
  subtitle,
  showBack = false,
  rightSlot,
  children,
  scroll = true,
  refreshing = false,
  onRefresh,
  bottomPadding = 28,
}: ScreenShellProps) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const header =
    title || showBack || rightSlot ? (
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          {showBack ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={() => router.back()}
              style={[
                styles.backBtn,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                },
              ]}
            >
              <Ionicons name="chevron-back" size={20} color={palette.text} />
            </Pressable>
          ) : null}
          {title ? (
            <View style={styles.headerTextWrap}>
              <Text style={[styles.title, { color: palette.text }]} numberOfLines={1}>
                {title}
              </Text>
              {subtitle ? (
                <Text style={[styles.subtitle, { color: palette.gold }]} numberOfLines={1}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>
        {rightSlot ? <View style={styles.rightSlot}>{rightSlot}</View> : null}
      </View>
    ) : null;

  const body = scroll ? (
    <ScrollView
      contentContainerStyle={[
        styles.scrollContent,
        {
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + bottomPadding,
        },
      ]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={palette.gold}
            colors={[palette.gold]}
          />
        ) : undefined
      }
    >
      {header}
      {children}
    </ScrollView>
  ) : (
    <View
      style={[
        styles.fixedContent,
        {
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + bottomPadding,
        },
      ]}
    >
      {header}
      {children}
    </View>
  );

  return (
    <LinearGradient colors={palette.heroGradient} style={styles.flex}>
      {/* Ambient editorial aura glows inspired by warm peach & soft mint washes */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View
          style={[
            styles.auraOrbTop,
            {
              backgroundColor:
                palette.mode === 'light'
                  ? 'rgba(255, 210, 166, 0.34)'
                  : 'rgba(200, 164, 93, 0.10)',
            },
          ]}
        />
        <View
          style={[
            styles.auraOrbSide,
            {
              backgroundColor:
                palette.mode === 'light'
                  ? 'rgba(189, 229, 219, 0.32)'
                  : 'rgba(114, 47, 55, 0.12)',
            },
          ]}
        />
      </View>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {body}
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  auraOrbTop: {
    position: 'absolute',
    top: -90,
    left: -60,
    width: 300,
    height: 300,
    borderRadius: 150,
  },
  auraOrbSide: {
    position: 'absolute',
    top: 120,
    right: -80,
    width: 260,
    height: 260,
    borderRadius: 130,
  },
  scrollContent: {
    paddingHorizontal: 18,
    gap: 14,
  },
  fixedContent: {
    flex: 1,
    paddingHorizontal: 18,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 4,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextWrap: {
    flex: 1,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 1,
  },
  rightSlot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
