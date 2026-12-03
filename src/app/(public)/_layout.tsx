import { Tabs } from 'expo-router';
import React from 'react';

import { FloatingTabBar, type FloatingTabConfig } from '@/components/FloatingTabBar';

export default function PublicTabsLayout() {
  const tabConfigs: Record<string, FloatingTabConfig> = {
    index: { icon: 'compass-outline', activeIcon: 'compass', label: 'Club' },
    tournaments: { icon: 'trophy-outline', activeIcon: 'trophy', label: 'Events' },
    rankings: { icon: 'podium-outline', activeIcon: 'podium', label: 'Rankings' },
  };

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <FloatingTabBar {...props} tabConfigs={tabConfigs} />}
    >
      <Tabs.Screen name="index" options={{ title: 'Club' }} />
      <Tabs.Screen name="tournaments" options={{ title: 'Events' }} />
      <Tabs.Screen name="rankings" options={{ title: 'Rankings' }} />
    </Tabs>
  );
}
