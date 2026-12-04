import { Redirect, Tabs } from 'expo-router';
import React from 'react';

import { FloatingTabBar, type FloatingTabConfig } from '@/components/FloatingTabBar';
import { isStaffUser } from '@/permissions/rbac';
import { useAppControlStore } from '@/state/appControlStore';
import { useAuthStore } from '@/state/authStore';
import { useI18n } from '@/utils/i18n';

export default function StaffTabsLayout() {
  const user = useAuthStore((s) => s.user);
  const isBootstrapping = useAuthStore((s) => s.isBootstrapping);
  const enableStaffWorkspace = useAppControlStore((s) => s.control.enableStaffWorkspace);
  const { t } = useI18n();

  if (!isBootstrapping && !user) {
    return <Redirect href="/auth/sign-in" />;
  }

  if (!isBootstrapping && user && (!isStaffUser(user) || !enableStaffWorkspace)) {
    return <Redirect href="/(player)" />;
  }

  const tabConfigs: Record<string, FloatingTabConfig> = {
    index: { icon: 'grid-outline', activeIcon: 'grid', label: t('operations') },
    players: { icon: 'people-outline', activeIcon: 'people', label: t('players') },
    scanner: { icon: 'scan-outline', activeIcon: 'scan', label: t('scanner') },
    rounds: { icon: 'git-network-outline', activeIcon: 'git-network', label: t('rounds') },
    connect: { icon: 'chatbubbles-outline', activeIcon: 'chatbubbles', label: t('connect') },
    more: { icon: 'options-outline', activeIcon: 'options', label: t('more') },
  };

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <FloatingTabBar {...props} tabConfigs={tabConfigs} />}
    >
      <Tabs.Screen name="index" options={{ title: t('operations') }} />
      <Tabs.Screen name="players" options={{ title: t('players') }} />
      <Tabs.Screen name="scanner" options={{ title: t('scanner') }} />
      <Tabs.Screen name="rounds" options={{ title: t('rounds') }} />
      <Tabs.Screen name="connect" options={{ title: t('connect') }} />
      <Tabs.Screen name="more" options={{ title: t('more') }} />
    </Tabs>
  );
}
