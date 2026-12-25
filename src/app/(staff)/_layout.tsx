import { Redirect, Tabs } from 'expo-router';
import React from 'react';

import { FloatingTabBar, type FloatingTabConfig } from '@/components/FloatingTabBar';
import { isStaffUser } from '@/permissions/rbac';
import { useAppControlStore } from '@/state/appControlStore';
import { useAuthStore } from '@/state/authStore';

export default function StaffTabsLayout() {
  const user = useAuthStore((s) => s.user);
  const isBootstrapping = useAuthStore((s) => s.isBootstrapping);
  const enableStaffWorkspace = useAppControlStore((s) => s.control.enableStaffWorkspace);

  if (!isBootstrapping && !user) {
    return <Redirect href="/auth/sign-in" />;
  }

  if (!isBootstrapping && user && (!isStaffUser(user) || !enableStaffWorkspace)) {
    return <Redirect href="/(player)" />;
  }

  // CKC Connect v1.0.8 Staff Bottom Navigation: Home, Chats, Calls, Tasks, Profile
  const tabConfigs: Record<string, FloatingTabConfig> = {
    index: { icon: 'home-outline', activeIcon: 'home', label: 'Home' },
    connect: { icon: 'chatbubbles-outline', activeIcon: 'chatbubbles', label: 'Chats' },
    calls: { icon: 'call-outline', activeIcon: 'call', label: 'Calls' },
    tasks: { icon: 'checkbox-outline', activeIcon: 'checkbox', label: 'Tasks' },
    profile: { icon: 'person-circle-outline', activeIcon: 'person-circle', label: 'Profile' },
  };

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <FloatingTabBar {...props} tabConfigs={tabConfigs} />}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="connect" options={{ title: 'Chats' }} />
      <Tabs.Screen name="calls" options={{ title: 'Calls' }} />
      <Tabs.Screen name="tasks" options={{ title: 'Tasks' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />

      {/* Additional CKC Connect Modules launched from Home & Menu */}
      <Tabs.Screen name="players" options={{ href: null }} />
      <Tabs.Screen name="scanner" options={{ href: null }} />
      <Tabs.Screen name="rounds" options={{ href: null }} />
      <Tabs.Screen name="more" options={{ href: null }} />
      <Tabs.Screen name="hr" options={{ href: null }} />
      <Tabs.Screen name="crm" options={{ href: null }} />
      <Tabs.Screen name="finance" options={{ href: null }} />
      <Tabs.Screen name="ai" options={{ href: null }} />
      <Tabs.Screen name="aws-control" options={{ href: null }} />
    </Tabs>
  );
}
