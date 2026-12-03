import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';

import {
  type CkcPalette,
  DARK_PALETTE,
  LIGHT_PALETTE,
  type ThemeModePreference,
} from './tokens';

const THEME_STORAGE_KEY = 'ckc.theme_preference.v1';

interface ThemeContextValue {
  preference: ThemeModePreference;
  palette: CkcPalette;
  isDark: boolean;
  setPreference: (next: ThemeModePreference) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue>({
  preference: 'light',
  palette: LIGHT_PALETTE,
  isDark: false,
  setPreference: async () => undefined,
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemeModePreference>('light');

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((saved) => {
        if (!mounted || !saved) return;
        if (saved === 'dark' || saved === 'light' || saved === 'system') {
          setPreferenceState(saved);
        }
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, []);

  const setPreference = useCallback(async (next: ThemeModePreference) => {
    setPreferenceState(next);
    try {
      await AsyncStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Storage failure must not crash UI theme switching.
    }
  }, []);

  const resolvedMode: 'dark' | 'light' =
    preference === 'system' ? (systemScheme === 'light' ? 'light' : 'dark') : preference;

  const palette = resolvedMode === 'light' ? LIGHT_PALETTE : DARK_PALETTE;

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      palette,
      isDark: resolvedMode === 'dark',
      setPreference,
    }),
    [preference, palette, resolvedMode, setPreference],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
