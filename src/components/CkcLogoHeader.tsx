import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

const CKC_LOGO = require('../../assets/branding/ckc-logo.jpg');

interface CkcLogoHeaderProps {
  size?: 'sm' | 'md' | 'lg';
  subtitle?: string;
  showTagline?: boolean;
  rightSlot?: React.ReactNode;
}

export function CkcLogoHeader({
  size = 'md',
  subtitle,
  showTagline = true,
  rightSlot,
}: CkcLogoHeaderProps) {
  const { palette } = useTheme();
  const logoDim = size === 'lg' ? 68 : size === 'sm' ? 38 : 48;

  return (
    <View style={styles.row}>
      <View style={styles.brandLeft}>
        <View
          style={[
            styles.logoFrame,
            {
              width: logoDim,
              height: logoDim,
              borderRadius: size === 'lg' ? 18 : 12,
              borderColor: palette.borderGold,
              backgroundColor: '#000000',
            },
          ]}
        >
          <Image
            source={CKC_LOGO}
            style={{ width: logoDim - 4, height: logoDim - 4, borderRadius: size === 'lg' ? 14 : 10 }}
            resizeMode="contain"
            accessibilityLabel="Chess Knight Club official logo"
          />
        </View>
        <View style={styles.textWrap}>
          <Text
            style={[
              styles.brandName,
              {
                color: palette.text,
                fontSize: size === 'lg' ? 21 : size === 'sm' ? 15 : 17,
              },
            ]}
            numberOfLines={1}
          >
            CHESS KNIGHT CLUB
          </Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: palette.gold }]} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : showTagline ? (
            <Text style={[styles.tagline, { color: palette.gold }]} numberOfLines={1}>
              THINK. COMPETE. CONQUER.
            </Text>
          ) : null}
        </View>
      </View>
      {rightSlot ? <View style={styles.rightSlot}>{rightSlot}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  brandLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  logoFrame: {
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
  brandName: {
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  tagline: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.8,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  rightSlot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
