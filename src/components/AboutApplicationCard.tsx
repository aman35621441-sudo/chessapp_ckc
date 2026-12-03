import { Ionicons } from '@expo/vector-icons';
import React, { useEffect } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { GlassCard } from '@/components/GlassCard';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import { useUpdateStore } from '@/state/updateStore';
import { useTheme } from '@/theme/ThemeProvider';
import { formatDateTime } from '@/utils/format';

export function AboutApplicationCard() {
  const { palette } = useTheme();
  const installed = useUpdateStore((s) => s.installed);
  const evaluation = useUpdateStore((s) => s.evaluation);
  const phase = useUpdateStore((s) => s.phase);
  const statusMessage = useUpdateStore((s) => s.statusMessage);
  const errorMessage = useUpdateStore((s) => s.errorMessage);
  const lastCheckedAtIso = useUpdateStore((s) => s.lastCheckedAtIso);
  const hydrateMeta = useUpdateStore((s) => s.hydrateMeta);
  const checkNow = useUpdateStore((s) => s.checkNow);

  useEffect(() => {
    if (!installed) {
      hydrateMeta();
    }
  }, [installed, hydrateMeta]);

  return (
    <GlassCard goldBorder style={styles.card}>
      <View style={styles.topRow}>
        <Text style={[styles.heading, { color: palette.text }]}>About Application</Text>
        <StatusPill label={installed?.channel ?? 'production'} tone="gold" />
      </View>

      <View style={[styles.metaBox, { borderColor: palette.border }]}>
        <Text style={[styles.metaText, { color: palette.textMuted }]}>
          Installed Version:{' '}
          <Text style={{ color: palette.text, fontWeight: '700' }}>
            v{installed?.appVersion ?? '1.0.1'}
          </Text>
          {'\n'}Build Number:{' '}
          <Text style={{ color: palette.text, fontWeight: '700' }}>
            {installed?.buildCode ?? 2}
          </Text>
          {'\n'}Runtime Version:{' '}
          <Text style={{ color: palette.text, fontWeight: '700' }}>
            {installed?.runtimeVersion ?? '1.0.1'}
          </Text>
          {'\n'}Active OTA Release:{' '}
          <Text style={{ color: palette.text, fontWeight: '700' }}>
            {installed?.otaUpdateId ?? 'Embedded Native Build'}
          </Text>
          {'\n'}Last Update Check:{' '}
          <Text style={{ color: palette.text, fontWeight: '700' }}>
            {lastCheckedAtIso ? formatDateTime(lastCheckedAtIso) : 'Not checked yet'}
          </Text>
        </Text>
      </View>

      {phase === 'up_to_date' && statusMessage ? (
        <Text style={[styles.infoLine, { color: palette.success }]}>
          ✓ {statusMessage}
        </Text>
      ) : phase === 'error' && errorMessage ? (
        <Text style={[styles.infoLine, { color: palette.danger }]}>
          {errorMessage}
        </Text>
      ) : null}

      {evaluation?.targetRelease?.releaseNotes ? (
        <View style={[styles.notesBox, { borderColor: palette.borderGold }]}>
          <Text style={[styles.notesLabel, { color: palette.gold }]}>
            Latest Release Notes (v{evaluation.targetRelease.appVersion})
          </Text>
          <Text style={[styles.notesBody, { color: palette.textMuted }]}>
            {evaluation.targetRelease.releaseNotes}
          </Text>
        </View>
      ) : null}

      <SpringButton
        title="Check for Updates"
        variant="outline"
        loading={phase === 'checking'}
        leftIcon={<Ionicons name="refresh-outline" size={18} color={palette.text} />}
        onPress={() => checkNow({ manual: true })}
      />

      <View style={styles.linksRow}>
        <Pressable
          onPress={() => Linking.openURL('https://www.chessknightclub.in')}
          style={[styles.linkPill, { borderColor: palette.border }]}
        >
          <Ionicons name="globe-outline" size={16} color={palette.gold} />
          <Text style={[styles.linkText, { color: palette.text }]}>Official Website</Text>
        </Pressable>

        <Pressable
          onPress={() => Linking.openURL('mailto:business@chessknightclub.in')}
          style={[styles.linkPill, { borderColor: palette.border }]}
        >
          <Ionicons name="mail-outline" size={16} color={palette.gold} />
          <Text style={[styles.linkText, { color: palette.text }]}>App Support</Text>
        </Pressable>
      </View>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heading: { fontSize: 16, fontWeight: '800' },
  metaBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  metaText: { fontSize: 12.5, lineHeight: 20 },
  infoLine: { fontSize: 12.5, fontWeight: '700' },
  notesBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 4,
  },
  notesLabel: { fontSize: 11.5, fontWeight: '800' },
  notesBody: { fontSize: 12.5, lineHeight: 18 },
  linksRow: { flexDirection: 'row', gap: 10 },
  linkPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  linkText: { fontSize: 12.5, fontWeight: '700' },
});
