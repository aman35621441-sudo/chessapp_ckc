import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import { ckcApi } from '@/services/apiClient';
import type { AppControlConfig } from '@/types/api';

const APP_CONTROL_CACHE_KEY = 'ckc.app.control.v1';

export const DEFAULT_APP_CONTROL: AppControlConfig = {
  heroBadge: 'Guest Preview Mode',
  heroTitle: 'Competitive Over-The-Board Chess, Engineered Cleanly',
  heroSubtitle:
    'Explore upcoming tournaments, official club rankings, and verify CKC IDs or certificates without signing in.',
  tagline: 'THINK. COMPETE. CONQUER.',
  announcementBannerEnabled: false,
  announcementBannerText: '',
  announcementBannerTone: 'gold',
  allowGuestMode: true,
  allowNewRegistrations: true,
  allowTournamentRegistration: true,
  enableAcademy: true,
  enableLivePairings: true,
  enableDigitalWallet: true,
  enableLichessTools: true,
  enableStaffWorkspace: true,
  enableQrCheckInScanner: true,
  enableBlogAndArticles: true,
  allowCoupons: true,
  requireBiometricForStaff: false,
  readOnlyMode: false,
  readOnlyMessage: 'Mobile submissions are temporarily paused for tournament sync.',
  defaultThemeMode: 'system',
  allowPaymentGateways: {
    razorpay: true,
    cashfree: false,
    phonepe: false,
    payu: false,
  },
  supportEmail: 'business@chessknightclub.in',
  supportPhone: '',
  whatsappInviteUrl: '',
  instagramHandle: '@chessknightclub',
  officialWebsiteUrl: 'https://www.chessknightclub.in',
  updatedAt: null,
  updatedBy: null,
};

interface AppControlStoreState {
  control: AppControlConfig;
  hydrated: boolean;
  hydrateControl: () => Promise<void>;
  refreshControl: () => Promise<void>;
}

export const useAppControlStore = create<AppControlStoreState>((set) => ({
  control: DEFAULT_APP_CONTROL,
  hydrated: false,

  hydrateControl: async () => {
    try {
      const raw = await AsyncStorage.getItem(APP_CONTROL_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AppControlConfig>;
        set((state) => ({
          control: {
            ...DEFAULT_APP_CONTROL,
            ...state.control,
            ...parsed,
            allowPaymentGateways: {
              ...DEFAULT_APP_CONTROL.allowPaymentGateways,
              ...(parsed.allowPaymentGateways ?? {}),
            },
          },
          hydrated: true,
        }));
        return;
      }
    } catch {
      // Fall back safely to defaults when offline/corrupted cache.
    }
    set({ hydrated: true });
  },

  refreshControl: async () => {
    try {
      const res = await ckcApi.getAppControl();
      if (res?.control) {
        const merged: AppControlConfig = {
          ...DEFAULT_APP_CONTROL,
          ...res.control,
          allowPaymentGateways: {
            ...DEFAULT_APP_CONTROL.allowPaymentGateways,
            ...(res.control.allowPaymentGateways ?? {}),
          },
        };
        set({ control: merged, hydrated: true });
        await AsyncStorage.setItem(APP_CONTROL_CACHE_KEY, JSON.stringify(merged)).catch(
          () => undefined,
        );
      }
    } catch {
      // Keep cached/default controls when offline so startup never blocks.
    }
  },
}));
