import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { useTheme } from '@/theme/ThemeProvider';

export type SpringButtonVariant = 'primary' | 'gold' | 'burgundy' | 'outline' | 'ghost';

interface SpringButtonProps {
  title: string;
  onPress: () => void;
  variant?: SpringButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function SpringButton({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  leftIcon,
  style,
  accessibilityLabel,
}: SpringButtonProps) {
  const { palette } = useTheme();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const isDisabled = disabled || loading;

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePress = () => {
    if (isDisabled) return;
    Haptics.impactAsync(
      variant === 'primary'
        ? Haptics.ImpactFeedbackStyle.Medium
        : Haptics.ImpactFeedbackStyle.Light,
    ).catch(() => undefined);
    onPress();
  };

  const textColor =
    variant === 'gold'
      ? '#171717'
      : variant === 'primary'
        ? palette.mode === 'light'
          ? '#FFFFFF'
          : '#171717'
        : variant === 'burgundy'
          ? '#F5EFE3'
          : variant === 'outline'
            ? palette.text
            : palette.gold;

  const content = (
    <View style={styles.inner}>
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <>
          {leftIcon}
          <Text style={[styles.label, { color: textColor }]} numberOfLines={1}>
            {title}
          </Text>
        </>
      )}
    </View>
  );

  return (
    <Animated.View style={[animatedStyle, isDisabled && styles.disabled, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || title}
        disabled={isDisabled}
        onPressIn={() => {
          if (!reducedMotion && !isDisabled) {
            scale.set(withSpring(0.97, { damping: 18, stiffness: 360 }));
          }
        }}
        onPressOut={() => {
          scale.set(withSpring(1, { damping: 18, stiffness: 360 }));
        }}
        onPress={handlePress}
        style={styles.pressable}
      >
        {variant === 'gold' ? (
          <LinearGradient
            colors={['#DFBE7D', '#C8A45D']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.gradientBox}
          >
            {content}
          </LinearGradient>
        ) : variant === 'primary' ? (
          <LinearGradient
            colors={palette.goldGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.gradientBox}
          >
            {content}
          </LinearGradient>
        ) : variant === 'burgundy' ? (
          <LinearGradient
            colors={palette.burgundyGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.gradientBox, { borderWidth: 1, borderColor: palette.borderGold }]}
          >
            {content}
          </LinearGradient>
        ) : (
          <View
            style={[
              styles.gradientBox,
              variant === 'outline' && {
                borderWidth: 1,
                borderColor: palette.borderGold,
                backgroundColor: palette.surface,
              },
            ]}
          >
            {content}
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pressable: {
    borderRadius: 999,
    overflow: 'hidden',
  },
  gradientBox: {
    minHeight: 48,
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  label: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  disabled: {
    opacity: 0.55,
  },
});
