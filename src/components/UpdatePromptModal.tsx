import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';

import { CkcLogoHeader } from '@/components/CkcLogoHeader';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import { useUpdateStore } from '@/state/updateStore';
import { useTheme } from '@/theme/ThemeProvider';
import { formatDateShort } from '@/utils/format';
import { formatBytes } from '@/utils/updatePolicy';

export function UpdatePromptModal() {
  const { palette } = useTheme();
  const modalVisible = useUpdateStore((s) => s.modalVisible);
  const installed = useUpdateStore((s) => s.installed);
  const evaluation = useUpdateStore((s) => s.evaluation);
  const phase = useUpdateStore((s) => s.phase);
  const progress = useUpdateStore((s) => s.progress);
  const statusMessage = useUpdateStore((s) => s.statusMessage);
  const errorMessage = useUpdateStore((s) => s.errorMessage);
  const startUpdateFlow = useUpdateStore((s) => s.startUpdateFlow);
  const checkNow = useUpdateStore((s) => s.checkNow);
  const dismissOptional = useUpdateStore((s) => s.dismissOptional);

  if (!modalVisible || !evaluation || evaluation.action === 'none') {
    return null;
  }

  const release = evaluation.targetRelease;
  const isMaintenance = evaluation.action === 'maintenance';
  const isDownloading = phase === 'downloading';
  const isError = phase === 'error';
  const pct = Math.round(progress * 100);

  return (
    <Modal
      visible={modalVisible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!evaluation.mandatory && !isDownloading) {
          dismissOptional();
        }
      }}
    >
      <View style={styles.backdrop}>
        <LinearGradient
          colors={['#171513', '#0D0D10', '#251417']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.sheet, { borderColor: palette.borderGold }]}
        >
          <CkcLogoHeader
            size="sm"
            subtitle={isMaintenance ? 'Maintenance Mode' : 'Application Update'}
          />

          <View style={styles.badges}>
            <StatusPill
              label={
                isMaintenance
                  ? 'Maintenance'
                  : evaluation.mandatory
                    ? 'Required Update'
                    : 'Update Available'
              }
              tone={isMaintenance || evaluation.mandatory ? 'warning' : 'gold'}
            />
            {release?.distributionChannel ? (
              <StatusPill label={release.distributionChannel} tone="neutral" />
            ) : null}
          </View>

          <Text style={[styles.title, { color: palette.ivory }]}>
            {isMaintenance
              ? 'Chess Knight Club Upgrade in Progress'
              : release
                ? `Version ${release.appVersion} Ready`
                : 'New CKC Update Ready'}
          </Text>

          {!isMaintenance ? (
            <View style={[styles.versionBox, { borderColor: palette.border }]}>
              <Text style={[styles.versionRow, { color: palette.textMuted }]}>
                Current: v{installed?.appVersion ?? '1.0.1'} (Build {installed?.buildCode ?? 2})
                {'\n'}New:{' '}
                <Text style={{ color: palette.goldBright, fontWeight: '800' }}>
                  v{release?.appVersion ?? installed?.appVersion ?? 'Latest'}
                  {release?.nativeVersionCode ? ` (Build ${release.nativeVersionCode})` : ''}
                </Text>
                {release?.publishedAtIso
                  ? `\nReleased: ${formatDateShort(release.publishedAtIso)}`
                  : ''}
                {release?.downloadSizeBytes
                  ? ` • Size: ${formatBytes(release.downloadSizeBytes)}`
                  : ''}
              </Text>
            </View>
          ) : null}

          <ScrollView style={styles.notesScroll}>
            <Text style={[styles.notesHeading, { color: palette.gold }]}>
              {isMaintenance ? 'Notice' : "What's New"}
            </Text>
            <Text style={[styles.notesBody, { color: palette.text }]}>
              {isMaintenance
                ? evaluation.reason
                : release?.releaseNotes?.trim() ||
                  'Includes performance improvements, bug fixes, and UI enhancements.'}
            </Text>
          </ScrollView>

          {isDownloading ? (
            <View style={styles.progressWrap}>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${pct}%`, backgroundColor: palette.goldBright },
                  ]}
                />
              </View>
              <Text style={[styles.statusText, { color: palette.goldBright }]}>
                {statusMessage || `Downloading... ${pct}%`}
              </Text>
            </View>
          ) : statusMessage && phase !== 'available' ? (
            <Text style={[styles.statusText, { color: palette.info }]}>
              {statusMessage}
            </Text>
          ) : null}

          {isError && errorMessage ? (
            <View
              style={[
                styles.errBox,
                { backgroundColor: palette.dangerSoft, borderColor: palette.danger },
              ]}
            >
              <Ionicons name="alert-circle-outline" size={17} color={palette.danger} />
              <Text style={[styles.errText, { color: palette.danger }]}>
                {errorMessage}
              </Text>
            </View>
          ) : null}

          {isMaintenance ? (
            <View style={styles.actions}>
              <SpringButton
                title="Check Status Again"
                loading={phase === 'checking'}
                onPress={() => checkNow({ manual: true })}
              />
            </View>
          ) : (
            <View style={styles.actions}>
              <SpringButton
                title={
                  isError
                    ? 'Retry Update'
                    : evaluation.action === 'ota'
                      ? 'Download & Apply OTA Update'
                      : 'Update Now'
                }
                loading={isDownloading}
                onPress={startUpdateFlow}
              />

              {!evaluation.mandatory ? (
                <SpringButton
                  title="Remind Me Later"
                  variant="ghost"
                  disabled={isDownloading}
                  onPress={dismissOptional}
                />
              ) : null}
            </View>
          )}
        </LinearGradient>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: 'center',
    padding: 20,
  },
  sheet: {
    borderRadius: 26,
    borderWidth: 1.5,
    padding: 20,
    gap: 12,
    maxHeight: '84%',
  },
  badges: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  title: { fontSize: 21, fontWeight: '800' },
  versionBox: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  versionRow: { fontSize: 13, lineHeight: 20 },
  notesScroll: { maxHeight: 150 },
  notesHeading: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  notesBody: { fontSize: 13.5, lineHeight: 20 },
  progressWrap: { gap: 6 },
  progressTrack: {
    height: 8,
    borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,0.12)',
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 99 },
  statusText: { fontSize: 12.5, fontWeight: '700' },
  errBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  errText: { fontSize: 12.5, fontWeight: '600', flex: 1 },
  actions: { gap: 8, marginTop: 4 },
});
