import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'gold' | 'neutral';

export function inferStatusTone(status?: string | null): StatusTone {
  const s = (status ?? '').trim().toLowerCase();
  if (
    s === 'paid' ||
    s === 'confirmed' ||
    s === 'approved' ||
    s === 'present' ||
    s === 'published' ||
    s === 'active' ||
    s === 'verified' ||
    s === 'resolved'
  ) {
    return 'success';
  }
  if (
    s === 'pending' ||
    s === 'waitlisted' ||
    s === 'draft' ||
    s === 'upcoming' ||
    s === 'open' ||
    s === 'registration_open'
  ) {
    return 'warning';
  }
  if (s === 'rejected' || s === 'failed' || s === 'cancelled' || s === 'absent' || s === 'revoked') {
    return 'danger';
  }
  if (s === 'live' || s === 'ongoing' || s === 'checked_in') {
    return 'info';
  }
  return 'gold';
}

export function StatusPill({
  label,
  tone,
}: {
  label?: string | null;
  tone?: StatusTone;
}) {
  const { palette } = useTheme();
  const safeLabel = String(label ?? 'pending');
  const resolved = tone ?? inferStatusTone(safeLabel);

  const colorMap: Record<StatusTone, { bg: string; text: string }> = {
    success: { bg: palette.successSoft, text: palette.success },
    warning: { bg: palette.warningSoft, text: palette.warning },
    danger: { bg: palette.dangerSoft, text: palette.danger },
    info: { bg: palette.infoSoft, text: palette.info },
    gold: { bg: palette.goldSoft, text: palette.goldBright },
    neutral: { bg: palette.surfaceHighlight, text: palette.textMuted },
  };

  const c = colorMap[resolved];

  return (
    <View style={[styles.pill, { backgroundColor: c.bg, borderColor: `${c.text}33` }]}>
      <Text style={[styles.text, { color: c.text }]} numberOfLines={1}>
        {safeLabel.replace(/_/g, ' ').toUpperCase()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
});
