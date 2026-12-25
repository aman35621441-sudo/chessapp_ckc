import {
  focusManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import {
  AppState,
  AppStateStatus,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { CkcLogoHeader } from '@/components/CkcLogoHeader';
import { GlassCard } from '@/components/GlassCard';
import { LaunchIntroOverlay } from '@/components/LaunchIntroOverlay';
import { SpringButton } from '@/components/SpringButton';
import { UpdatePromptModal } from '@/components/UpdatePromptModal';
import { isStaffUser } from '@/permissions/rbac';
import {
  configureNotificationChannel,
  registerDevicePushToken,
} from '@/services/notifications';
import { useAppControlStore } from '@/state/appControlStore';
import { useAuthStore } from '@/state/authStore';
import { useUpdateStore } from '@/state/updateStore';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { I18nProvider } from '@/utils/i18n';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 120_000,
      gcTime: 1000 * 60 * 30,
      retry: 1,
      refetchOnReconnect: true,
      refetchOnWindowFocus: false,
    },
  },
});

const FOREGROUND_REFRESH_COOLDOWN_MS = 5 * 60 * 1000;
let lastForegroundRefreshAt = 0;

function RootNavigator() {
  const { palette, isDark } = useTheme();
  const router = useRouter();
  const isBootstrapping = useAuthStore((s) => s.isBootstrapping);
  const bootstrap = useAuthStore((s) => s.bootstrap);
  const biometricLocked = useAuthStore((s) => s.biometricLocked);
  const unlockWithBiometrics = useAuthStore((s) => s.unlockWithBiometrics);
  const signOut = useAuthStore((s) => s.signOut);
  const user = useAuthStore((s) => s.user);
  const hydrateMeta = useUpdateStore((s) => s.hydrateMeta);
  const checkNow = useUpdateStore((s) => s.checkNow);
  const hydrateControl = useAppControlStore((s) => s.hydrateControl);
  const refreshControl = useAppControlStore((s) => s.refreshControl);

  const [introDone, setIntroDone] = useState(false);

  useEffect(() => {
    bootstrap();
    configureNotificationChannel().catch(() => undefined);
    hydrateControl()
      .then(() => refreshControl())
      .catch(() => undefined);
    hydrateMeta()
      .then(() => checkNow())
      .catch(() => undefined);
  }, [bootstrap, hydrateControl, refreshControl, hydrateMeta, checkNow]);

  useEffect(() => {
    if (!isBootstrapping) {
      SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [isBootstrapping]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      focusManager.setFocused(state === 'active');
      if (state === 'active') {
        const now = Date.now();
        if (now - lastForegroundRefreshAt >= FOREGROUND_REFRESH_COOLDOWN_MS) {
          lastForegroundRefreshAt = now;
          refreshControl().catch(() => undefined);
          checkNow().catch(() => undefined);
        }
      }
    });
    let tokenSub: { remove: () => void } | null = null;
    try {
      tokenSub = Notifications.addPushTokenListener(() => {
        if (useAuthStore.getState().user) {
          registerDevicePushToken(true).catch(() => undefined);
        }
      });
    } catch {
      // Remote push token listeners are unavailable in Expo Go on Android SDK 53+
    }
    const responseSub = Notifications.addNotificationResponseReceivedListener((res) => {
      const data = res.notification.request.content.data as
        | { screen?: string; deepLink?: string }
        | undefined;
      const target = String(data?.screen || data?.deepLink || '').trim();
      if (!target || !target.startsWith('/')) return;
      const currentUser = useAuthStore.getState().user;
      if (target.startsWith('/(staff)') && !isStaffUser(currentUser)) {
        router.push('/notifications');
        return;
      }
      router.push(target as never);
    });
    return () => {
      sub.remove();
      tokenSub?.remove();
      responseSub.remove();
    };
  }, [checkNow, refreshControl, router]);

  if (user && biometricLocked) {
    return (
      <View
        style={[
          styles.lockScreen,
          { backgroundColor: palette.bg },
        ]}
      >
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <GlassCard goldBorder style={styles.lockCard}>
          <CkcLogoHeader size="lg" subtitle="Biometric Protection Active" />
          <Text style={[styles.lockDesc, { color: palette.textMuted }]}>
            Verify your fingerprint or Face ID to open your Chess Knight Club workspace.
          </Text>
          <SpringButton
            title="Unlock CKC Workspace"
            onPress={() => {
              unlockWithBiometrics();
            }}
          />
          <SpringButton
            title="Sign Out"
            variant="ghost"
            onPress={() => {
              signOut();
            }}
          />
        </GlassCard>
      </View>
    );
  }

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.bg },
          animation: 'fade_from_bottom',
        }}
      />
      <UpdatePromptModal />
      {!introDone ? (
        <LaunchIntroOverlay
          readyToDismiss={!isBootstrapping}
          onFinish={() => setIntroDone(true)}
        />
      ) : null}
    </>
  );
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(err: unknown) {
    return {
      hasError: true,
      message: err instanceof Error ? err.message : 'Unexpected display error',
    };
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }
    return (
      <View style={styles.lockScreen}>
        <GlassCard goldBorder style={styles.lockCard}>
          <CkcLogoHeader size="md" subtitle="Screen Recovery" />
          <Text style={[styles.lockDesc, { color: '#E4E4E7' }]}>
            {this.state.message || 'An unexpected error occurred on this screen.'}
          </Text>
          <SpringButton
            title="Retry Screen"
            onPress={() => this.setState({ hasError: false, message: '' })}
          />
        </GlassCard>
      </View>
    );
  }
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <I18nProvider>
              <AppErrorBoundary>
                <RootNavigator />
                {process.env.EXPO_PUBLIC_APP_CHANNEL === 'preview' ? (
                  <View pointerEvents="none" style={styles.previewPill}>
                    <Text style={styles.previewPillText}>DRAFT PREVIEW</Text>
                  </View>
                ) : null}
              </AppErrorBoundary>
            </I18nProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  lockScreen: {
    flex: 1,
    justifyContent: 'center',
    padding: 22,
  },
  lockCard: {
    gap: 16,
  },
  lockDesc: {
    fontSize: 14,
    lineHeight: 20,
  },
  previewPill: {
    position: 'absolute',
    top: 44,
    right: 12,
    backgroundColor: 'rgba(200, 164, 93, 0.92)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    zIndex: 9999,
  },
  previewPillText: {
    color: '#09090B',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
});
