import * as Haptics from 'expo-haptics';
import React from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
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
import { RADII } from '@/theme/tokens';

interface GlassCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  goldBorder?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
}

export function GlassCard({
  children,
  style,
  goldBorder = false,
  onPress,
  accessibilityLabel,
}: GlassCardProps) {
  const { palette } = useTheme();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const cardStyle: ViewStyle = {
    backgroundColor: palette.surfaceGlass,
    borderColor: goldBorder ? palette.borderGold : palette.border,
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: 16,
  };

  const flatStyle = (StyleSheet.flatten(style) ?? {}) as ViewStyle;
  const outerLayout: ViewStyle = {
    ...(flatStyle.flex !== undefined ? { flex: flatStyle.flex } : {}),
    ...(flatStyle.flexGrow !== undefined ? { flexGrow: flatStyle.flexGrow } : {}),
    ...(flatStyle.flexShrink !== undefined ? { flexShrink: flatStyle.flexShrink } : {}),
    ...(flatStyle.width !== undefined ? { width: flatStyle.width } : {}),
    ...(flatStyle.minWidth !== undefined ? { minWidth: flatStyle.minWidth } : {}),
    ...(flatStyle.maxWidth !== undefined ? { maxWidth: flatStyle.maxWidth } : {}),
    ...(flatStyle.alignSelf !== undefined ? { alignSelf: flatStyle.alignSelf } : {}),
  };

  const innerFill: ViewStyle | undefined =
    outerLayout.width !== undefined || outerLayout.flex !== undefined
      ? { width: '100%' }
      : undefined;

  if (!onPress) {
    return <View style={[cardStyle, styles.shadow, style]}>{children}</View>;
  }

  return (
    <Animated.View style={[animatedStyle, outerLayout]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPressIn={() => {
          if (!reducedMotion) {
            scale.set(withSpring(0.982, { damping: 18, stiffness: 320 }));
          }
        }}
        onPressOut={() => {
          scale.set(withSpring(1, { damping: 18, stiffness: 320 }));
        }}
        onPress={() => {
          Haptics.selectionAsync().catch(() => undefined);
          onPress();
        }}
        style={[cardStyle, styles.shadow, style, innerFill]}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  shadow: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 16,
    elevation: 5,
  },
});
