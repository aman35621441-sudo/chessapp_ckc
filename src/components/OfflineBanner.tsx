import { Ionicons } from '@expo/vector-icons';
import NetInfo from '@react-native-community/netinfo';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { useI18n } from '@/utils/i18n';

export function useNetworkOnline() {
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const reachable = state.isConnected !== false && state.isInternetReachable !== false;
      setIsOnline(reachable);
    });
    return () => unsubscribe();
  }, []);

  return isOnline;
}

export function OfflineBanner({ onRetry }: { onRetry?: () => void }) {
  const isOnline = useNetworkOnline();
  const { palette } = useTheme();
  const { t } = useI18n();

  if (isOnline) return null;

  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor: palette.warningSoft,
          borderColor: `${palette.warning}55`,
        },
      ]}
    >
      <View style={styles.left}>
        <Ionicons name="cloud-offline-outline" size={16} color={palette.warning} />
        <Text style={[styles.text, { color: palette.text }]} numberOfLines={2}>
          {t('offlineNotice')}
        </Text>
      </View>
      {onRetry ? (
        <Pressable onPress={onRetry} style={styles.retryBtn}>
          <Text style={[styles.retryText, { color: palette.warning }]}>{t('syncNow')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  text: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  retryBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  retryText: {
    fontSize: 12,
    fontWeight: '800',
  },
});
