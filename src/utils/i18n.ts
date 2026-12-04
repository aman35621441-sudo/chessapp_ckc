import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type AppLanguage = 'en' | 'hi';

const LANG_STORAGE_KEY = 'ckc.language.v1';

const DICTIONARIES = {
  en: {
    tagline: 'THINK. COMPETE. CONQUER.',
    home: 'Home',
    tournaments: 'Tournaments',
    live: 'Live',
    wallet: 'Wallet',
    profile: 'Profile',
    operations: 'Operations',
    players: 'Players',
    scanner: 'Scanner',
    rounds: 'Rounds',
    connect: 'Connect',
    more: 'More',
    playerWorkspace: 'Player Mode',
    staffWorkspace: 'Staff Ops',
    signIn: 'Sign In',
    createAccount: 'Create Player Account',
    staffLogin: 'Staff & Official Login',
    exploreGuest: 'Explore as Guest',
    offlineNotice: 'Offline mode — showing verified cached records',
    syncNow: 'Refresh',
    academy: 'CKC Academy',
    notifications: 'Notifications',
    support: 'Contact Support',
    verifyCenter: 'Verification Desk',
  },
  hi: {
    tagline: 'THINK. COMPETE. CONQUER.',
    home: 'होम',
    tournaments: 'टूर्नामेंट',
    live: 'लाइव',
    wallet: 'वॉलेट',
    profile: 'प्रोफ़ाइल',
    operations: 'संचालन',
    players: 'खिलाड़ी',
    scanner: 'स्कैनर',
    rounds: 'राउंड्स',
    connect: 'टीम चैट',
    more: 'अधिक',
    playerWorkspace: 'प्लेयर मोड',
    staffWorkspace: 'स्टाफ़ ऑप्स',
    signIn: 'साइन इन',
    createAccount: 'नया खिलाड़ी खाता',
    staffLogin: 'स्टाफ़ लॉगिन',
    exploreGuest: 'अतिथि के रूप में देखें',
    offlineNotice: 'ऑफ़लाइन मोड — सहेजा गया डेटा दिखाया जा रहा है',
    syncNow: 'रिफ़्रेश',
    academy: 'CKC अकादमी',
    notifications: 'सूचनाएं',
    support: 'सहायता संपर्क',
    verifyCenter: 'सत्यापन केंद्र',
  },
} as const;

export type TranslationKey = keyof typeof DICTIONARIES.en;

interface I18nContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => Promise<void>;
  t: (key: TranslationKey) => string;
}

const I18nContext = createContext<I18nContextValue>({
  language: 'en',
  setLanguage: async () => undefined,
  t: (key) => DICTIONARIES.en[key],
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>('en');

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(LANG_STORAGE_KEY)
      .then((saved) => {
        if (active && (saved === 'en' || saved === 'hi')) {
          setLanguageState(saved);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const setLanguage = useCallback(async (lang: AppLanguage) => {
    setLanguageState(lang);
    try {
      await AsyncStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage persistence errors.
    }
  }, []);

  const t = useCallback(
    (key: TranslationKey) => DICTIONARIES[language][key] ?? DICTIONARIES.en[key],
    [language],
  );

  const value = useMemo(() => ({ language, setLanguage, t }), [language, setLanguage, t]);

  return React.createElement(I18nContext.Provider, { value }, children);
}

export function useI18n() {
  return useContext(I18nContext);
}
