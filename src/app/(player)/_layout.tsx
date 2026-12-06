import { Redirect, Tabs } from 'expo-router';
import React from 'react';

import { FloatingTabBar, type FloatingTabConfig } from '@/components/FloatingTabBar';
import { useAuthStore } from '@/state/authStore';
import { useI18n } from '@/utils/i18n';

export default function PlayerTabsLayout() {
  const user = useAuthStore((s) => s.user);
  const isBootstrapping = useAuthStore((s) => s.isBootstrapping);
  const { t } = useI18n();

  if (!isBootstrapping && !user) {
    return <Redirect href="/auth/sign-in" />;
  }

  if (!isBootstrapping && user?.role === 'admin') {
    return <Redirect href="/(staff)" />;
  }

  const tabConfigs: Record<string, FloatingTabConfig> = {
    index: { icon: 'home-outline', activeIcon: 'home', label: t('home') },
    tournaments: { icon: 'trophy-outline', activeIcon: 'trophy', label: t('tournaments') },
    live: { icon: 'pulse-outline', activeIcon: 'pulse', label: t('live') },
    wallet: { icon: 'card-outline', activeIcon: 'card', label: t('wallet') },
    profile: { icon: 'person-outline', activeIcon: 'person', label: t('profile') },
  };

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <FloatingTabBar {...props} tabConfigs={tabConfigs} />}
    >
      <Tabs.Screen name="index" options={{ title: t('home') }} />
      <Tabs.Screen name="tournaments" options={{ title: t('tournaments') }} />
      <Tabs.Screen name="live" options={{ title: t('live') }} />
      <Tabs.Screen name="wallet" options={{ title: t('wallet') }} />
      <Tabs.Screen name="profile" options={{ title: t('profile') }} />
    </Tabs>
  );
}
