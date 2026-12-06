import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

export type PastelTone = 'lavender' | 'peach' | 'sky' | 'mint';

interface PastelOverviewCardProps {
  value: string | number;
  label: string;
  tone: PastelTone;
  onPress?: () => void;
}

const OVERVIEW_ICONS: Record<PastelTone, keyof typeof Ionicons.glyphMap> = {
  lavender: 'trophy-outline',
  peach: 'notifications-outline',
  sky: 'albums-outline',
  mint: 'podium-outline',
};

export function PastelOverviewCard({
  value,
  label,
  tone,
  onPress,
}: PastelOverviewCardProps) {
  const { palette } = useTheme();

  const toneMap: Record<PastelTone, { bg: string; stroke: string }> = {
    lavender: { bg: palette.goldSoft, stroke: palette.goldBright },
    peach: { bg: palette.goldSoft, stroke: palette.goldBright },
    sky: { bg: palette.surfaceHighlight, stroke: palette.text },
    mint: { bg: palette.surfaceHighlight, stroke: palette.text },
  };

  const { bg, stroke } = toneMap[tone];

  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'summary'}
      accessibilityLabel={`${label}: ${value}`}
      onPress={() => {
        if (!onPress) return;
        Haptics.selectionAsync().catch(() => undefined);
        onPress();
      }}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: palette.surface, opacity: pressed && onPress ? 0.9 : 1 },
      ]}
    >
      <View style={styles.topRow}>
        <Text style={[styles.value, { color: palette.text }]} numberOfLines={1}>
          {value}
        </Text>
        <View style={[styles.icon, { backgroundColor: bg }]}>
          <Ionicons name={OVERVIEW_ICONS[tone]} color={stroke} size={18} />
        </View>
      </View>

      <View style={styles.bottomRow}>
        <Text style={[styles.label, { color: palette.textMuted }]} numberOfLines={1}>
          {label}
        </Text>
        {onPress ? <Ionicons name="chevron-forward" size={14} color={palette.textMuted} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: '46%',
    borderRadius: 20,
    paddingHorizontal: 15,
    paddingVertical: 14,
    gap: 14,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  icon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  value: {
    fontSize: 27,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
});
