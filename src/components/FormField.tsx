import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { RADII } from '@/theme/tokens';

interface FormFieldProps extends TextInputProps {
  label: string;
  error?: string;
  helperText?: string;
  leftIcon?: keyof typeof Ionicons.glyphMap;
  isPassword?: boolean;
}

export function FormField({
  label,
  error,
  helperText,
  leftIcon,
  isPassword = false,
  style,
  ...inputProps
}: FormFieldProps) {
  const { palette } = useTheme();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);

  const borderColor = error
    ? palette.danger
    : focused
      ? palette.gold
      : palette.border;

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: palette.textMuted }]}>{label}</Text>
      <View
        style={[
          styles.inputBox,
          {
            backgroundColor: palette.surface,
            borderColor,
          },
        ]}
      >
        {leftIcon ? (
          <Ionicons
            name={leftIcon}
            size={18}
            color={focused ? palette.gold : palette.textSubtle}
            style={styles.leftIcon}
          />
        ) : null}
        <TextInput
          {...inputProps}
          secureTextEntry={isPassword ? !revealed : inputProps.secureTextEntry}
          placeholderTextColor={palette.textSubtle}
          onFocus={(e) => {
            setFocused(true);
            inputProps.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            inputProps.onBlur?.(e);
          }}
          style={[
            styles.input,
            { color: palette.text },
            inputProps.multiline && styles.multiline,
            style,
          ]}
        />
        {isPassword ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={revealed ? 'Hide password' : 'Show password'}
            onPress={() => setRevealed((prev) => !prev)}
            style={styles.eyeBtn}
          >
            <Ionicons
              name={revealed ? 'eye-off-outline' : 'eye-outline'}
              size={19}
              color={palette.textMuted}
            />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text style={[styles.error, { color: palette.danger }]}>{error}</Text>
      ) : helperText ? (
        <Text style={[styles.helper, { color: palette.textSubtle }]}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
  },
  label: {
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 14,
    minHeight: 50,
  },
  leftIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 11,
  },
  multiline: {
    minHeight: 96,
    textAlignVertical: 'top',
  },
  eyeBtn: {
    padding: 6,
    marginLeft: 6,
  },
  error: {
    fontSize: 12,
    fontWeight: '600',
  },
  helper: {
    fontSize: 11.5,
  },
});
