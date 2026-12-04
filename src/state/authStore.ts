import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import { create } from 'zustand';

import { isStaffUser } from '@/permissions/rbac';
import {
  ckcApi,
  getStoredAuthToken,
  onUnauthorizedResponse,
  setStoredAuthToken,
} from '@/services/apiClient';
import {
  registerDevicePushToken,
  unregisterDevicePushToken,
} from '@/services/notifications';
import { clearAllUserCaches } from '@/services/offlineCache';
import type { AuthUser } from '@/types/api';

const ONBOARDING_SEEN_KEY = 'ckc.onboarding_seen.v1';
const BIOMETRIC_ENABLED_KEY = 'ckc.biometric_enabled.v1';

export type WorkspaceMode = 'player' | 'staff';

interface AuthState {
  isBootstrapping: boolean;
  hasSeenOnboarding: boolean;
  isGuestMode: boolean;
  user: AuthUser | null;
  tokenPresent: boolean;
  workspaceMode: WorkspaceMode;
  biometricEnabled: boolean;
  biometricLocked: boolean;
  downtimeMessage: string | null;

  bootstrap: () => Promise<void>;
  completeOnboarding: () => Promise<void>;
  enterGuestMode: () => void;
  setSession: (token: string, user: AuthUser, preferredMode?: WorkspaceMode) => Promise<void>;
  refreshUser: () => Promise<AuthUser | null>;
  switchWorkspace: (nextMode: WorkspaceMode) => void;
  setBiometricEnabled: (enabled: boolean) => Promise<boolean>;
  unlockWithBiometrics: () => Promise<boolean>;
  signOut: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => {
  onUnauthorizedResponse(() => {
    set({
      user: null,
      tokenPresent: false,
      workspaceMode: 'player',
      biometricLocked: false,
    });
  });

  return {
    isBootstrapping: true,
    hasSeenOnboarding: false,
    isGuestMode: false,
    user: null,
    tokenPresent: false,
    workspaceMode: 'player',
    biometricEnabled: false,
    biometricLocked: false,
    downtimeMessage: null,

    bootstrap: async () => {
      try {
        const [seenFlag, bioFlag, token] = await Promise.all([
          AsyncStorage.getItem(ONBOARDING_SEEN_KEY),
          AsyncStorage.getItem(BIOMETRIC_ENABLED_KEY),
          getStoredAuthToken(),
        ]);

        const biometricEnabled = bioFlag === 'true';
        const hasSeenOnboarding = seenFlag === 'true';

        if (token) {
          try {
            const me = await ckcApi.getMe();
            const canStaff = isStaffUser(me.user);
            set({
              isBootstrapping: false,
              hasSeenOnboarding: true,
              user: me.user,
              tokenPresent: true,
              workspaceMode: canStaff ? 'staff' : 'player',
              biometricEnabled,
              biometricLocked: biometricEnabled,
              isGuestMode: false,
            });
            registerDevicePushToken(true).catch(() => undefined);
            return;
          } catch {
            await setStoredAuthToken(null);
          }
        }

        // Also check maintenance state cleanly without blocking startup.
        try {
          const dt = await ckcApi.getDowntime();
          const active = Boolean(dt.downtime?.active ?? dt.downtime?.isActive);
          set({
            downtimeMessage: active
              ? dt.downtime?.message ?? 'Chess Knight Club maintenance is in progress.'
              : null,
          });
        } catch {
          // Offline or reachable later.
        }

        set({
          isBootstrapping: false,
          hasSeenOnboarding,
          user: null,
          tokenPresent: false,
          workspaceMode: 'player',
          biometricEnabled: false,
          biometricLocked: false,
        });
      } catch {
        set({ isBootstrapping: false });
      }
    },

    completeOnboarding: async () => {
      set({ hasSeenOnboarding: true });
      try {
        await AsyncStorage.setItem(ONBOARDING_SEEN_KEY, 'true');
      } catch {
        // Ignore persistence failures.
      }
    },

    enterGuestMode: () => {
      set({ isGuestMode: true, hasSeenOnboarding: true });
      AsyncStorage.setItem(ONBOARDING_SEEN_KEY, 'true').catch(() => undefined);
    },

    setSession: async (token, user, preferredMode) => {
      await setStoredAuthToken(token);
      await AsyncStorage.setItem(ONBOARDING_SEEN_KEY, 'true').catch(() => undefined);
      const staffCapable = isStaffUser(user);
      const resolvedMode: WorkspaceMode =
        preferredMode === 'staff' && staffCapable
          ? 'staff'
          : preferredMode === 'player'
            ? 'player'
            : staffCapable
              ? 'staff'
              : 'player';

      set({
        user,
        tokenPresent: true,
        isGuestMode: false,
        hasSeenOnboarding: true,
        workspaceMode: resolvedMode,
        biometricLocked: false,
      });
      registerDevicePushToken(true).catch(() => undefined);
    },

    refreshUser: async () => {
      try {
        const res = await ckcApi.getMe();
        set({ user: res.user, tokenPresent: true });
        return res.user;
      } catch {
        return null;
      }
    },

    switchWorkspace: (nextMode) => {
      const currentUser = get().user;
      if (nextMode === 'staff' && !isStaffUser(currentUser)) {
        set({ workspaceMode: 'player' });
        return;
      }
      set({ workspaceMode: nextMode });
    },

    setBiometricEnabled: async (enabled) => {
      if (enabled) {
        const hasHardware = await LocalAuthentication.hasHardwareAsync();
        const enrolled = await LocalAuthentication.isEnrolledAsync();
        if (!hasHardware || !enrolled) {
          return false;
        }
        const auth = await LocalAuthentication.authenticateAsync({
          promptMessage: 'Enable biometric unlock for Chess Knight Club',
          fallbackLabel: 'Use Device Passcode',
        });
        if (!auth.success) {
          return false;
        }
      }
      set({ biometricEnabled: enabled, biometricLocked: false });
      await AsyncStorage.setItem(BIOMETRIC_ENABLED_KEY, enabled ? 'true' : 'false').catch(
        () => undefined,
      );
      return true;
    },

    unlockWithBiometrics: async () => {
      try {
        const result = await LocalAuthentication.authenticateAsync({
          promptMessage: 'Unlock Chess Knight Club',
          fallbackLabel: 'Use Passcode',
        });
        if (result.success) {
          set({ biometricLocked: false });
          return true;
        }
        return false;
      } catch {
        return false;
      }
    },

    signOut: async () => {
      const userId = get().user?.id;
      await unregisterDevicePushToken().catch(() => undefined);
      await ckcApi.logout();
      if (userId) {
        await clearAllUserCaches(userId);
      }
      await AsyncStorage.setItem(BIOMETRIC_ENABLED_KEY, 'false').catch(() => undefined);
      set({
        user: null,
        tokenPresent: false,
        isGuestMode: false,
        workspaceMode: 'player',
        biometricEnabled: false,
        biometricLocked: false,
      });
    },
  };
});
