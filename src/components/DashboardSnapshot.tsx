import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { GlassCard } from '@/components/GlassCard';
import { useTheme } from '@/theme/ThemeProvider';

interface SnapshotMetric {
  label: string;
  value: number;
}

interface DashboardSnapshotProps {
  title: string;
  value: string | number;
  caption: string;
  metrics: readonly SnapshotMetric[];
  onPress?: () => void;
}

export function DashboardSnapshot({
  title,
  value,
  caption,
  metrics,
  onPress,
}: DashboardSnapshotProps) {
  const { palette } = useTheme();
  const highest = Math.max(1, ...metrics.map((metric) => metric.value));
  const chartAccent = palette.mode === 'light' ? '#F4682B' : palette.gold;

  return (
    <GlassCard
      accessibilityLabel={`${title}. ${value} ${caption}. ${metrics
        .map((metric) => `${metric.label}: ${metric.value}`)
        .join(', ')}`}
      onPress={onPress}
      style={styles.card}
    >
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
          {title}
        </Text>
        {onPress ? (
          <View style={[styles.action, { backgroundColor: palette.surfaceHighlight }]}>
            <Ionicons name="arrow-forward" color={palette.text} size={17} />
          </View>
        ) : null}
      </View>
      <View style={styles.body}>
        <View style={styles.summary}>
          <Text style={[styles.value, { color: palette.text }]}>{value}</Text>
          <Text style={[styles.caption, { color: palette.textMuted }]}>{caption}</Text>
        </View>
        <View style={styles.chart}>
          {metrics.map((metric) => (
            <View
              key={metric.label}
              accessible
              accessibilityLabel={`${metric.label}: ${metric.value}`}
              style={styles.column}
            >
              <Text style={[styles.count, { color: palette.textMuted }]} numberOfLines={1}>
                {metric.value}
              </Text>
              {metric.value > 0 ? (
                <LinearGradient
                  colors={[chartAccent, palette.goldSoft]}
                  style={[styles.bar, { height: Math.max(6, 64 * metric.value / highest) }]}
                >
                  {Array.from({ length: 9 }, (_, index) => (
                    <View key={index} style={styles.stripe} />
                  ))}
                </LinearGradient>
              ) : (
                <View style={[styles.baseline, { backgroundColor: palette.border }]} />
              )}
              <Text style={[styles.metric, { color: palette.textMuted }]}>
                {metric.label}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { flexShrink: 1, fontSize: 15, fontWeight: '700', letterSpacing: -0.15 },
  action: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  body: { flexDirection: 'row', alignItems: 'flex-end', gap: 14 },
  summary: { flex: 4, justifyContent: 'flex-end', gap: 3 },
  value: { fontSize: 43, fontWeight: '800', letterSpacing: -2.5, fontVariant: ['tabular-nums'] },
  caption: { fontSize: 13, lineHeight: 18 },
  chart: { flex: 6, minHeight: 100, flexDirection: 'row', justifyContent: 'flex-end', gap: 4 },
  column: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', gap: 4 },
  count: { fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  bar: { width: '100%', overflow: 'hidden', borderTopLeftRadius: 3, borderTopRightRadius: 3,
    flexDirection: 'row', justifyContent: 'space-evenly' },
  stripe: { width: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255, 255, 255, 0.36)' },
  baseline: { height: 1, width: '100%' },
  metric: { fontSize: 10, textAlign: 'center' },
});
