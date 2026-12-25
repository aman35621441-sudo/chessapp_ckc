import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Application from 'expo-application';
import * as Device from 'expo-device';
import {
  AndroidImportance,
  getDevicePushTokenAsync,
  getExpoPushTokenAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { Platform } from 'react-native';

import { ckcApi } from '@/services/apiClient';

export {
  buildNotificationFeedFromPortal,
  type CkcNotificationItem,
} from '@/utils/notificationsFeed';

const READ_IDS_KEY = 'ckc.read_notifications.v1';
const LAST_PUSH_TOKEN_KEY = 'ckc.expo_push_token.v1';

setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function configureNotificationChannel(): Promise<void> {
  if (Platform.OS === 'android') {
    await setNotificationChannelAsync('ckc-tournaments', {
      name: 'CKC Tournaments & Pairings',
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 220, 120, 220],
      lightColor: '#C8A45D',
    });
    await setNotificationChannelAsync('ckc_connect_messages', {
      name: 'CKC Connect Messages',
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 180, 90, 180],
      lightColor: '#C8A45D',
    });
    await setNotificationChannelAsync('ckc_connect_calls', {
      name: 'CKC Connect Incoming Calls',
      importance: AndroidImportance.MAX,
      vibrationPattern: [0, 500, 300, 500, 300, 500],
      lightColor: '#722F37',
      lockscreenVisibility: 1,
    });
  }
}

export async function requestNotificationPermissions(): Promise<{
  granted: boolean;
  canAskAgain: boolean;
  isPhysicalDevice: boolean;
}> {
  const existing = await getPermissionsAsync();
  let status = existing.status;
  let canAskAgain = existing.canAskAgain;

  if (status !== 'granted' && canAskAgain) {
    const requested = await requestPermissionsAsync();
    status = requested.status;
    canAskAgain = requested.canAskAgain;
  }

  return {
    granted: status === 'granted',
    canAskAgain,
    isPhysicalDevice: Device.isDevice,
  };
}

export async function registerDevicePushToken(onlyIfGranted = true): Promise<string | null> {
  try {
    if (!Device.isDevice || Platform.OS === 'web') return null;
    const perm = await getPermissionsAsync();
    if (!perm.granted && onlyIfGranted) return null;
    if (!perm.granted && perm.canAskAgain) {
      const req = await requestPermissionsAsync();
      if (!req.granted) return null;
    } else if (!perm.granted) {
      return null;
    }

    const projectId =
      (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas
        ?.projectId ?? Constants.easConfig?.projectId;
    const [expoRes, fcmRes] = await Promise.all([
      getExpoPushTokenAsync(projectId ? { projectId } : undefined).catch(
        async () => getExpoPushTokenAsync().catch(() => null),
      ),
      Platform.OS === 'android' ? getDevicePushTokenAsync().catch(() => null) : Promise.resolve(null),
    ]);
    const fcmToken = typeof fcmRes?.data === 'string' ? fcmRes.data : null;
    const expoToken = expoRes?.data ?? null;
    const primaryToken = fcmToken || expoToken;
    if (!primaryToken) return null;

    await AsyncStorage.setItem(LAST_PUSH_TOKEN_KEY, primaryToken).catch(() => undefined);
    const meta = {
      platform: (Platform.OS === 'ios' ? 'ios' : 'android') as 'ios' | 'android',
      deviceName: Device.modelName ?? Device.deviceName ?? 'Android Device',
      appVersion: Application.nativeApplicationVersion ?? '1.0.8',
    };
    if (fcmToken) {
      await ckcApi.registerPushToken({ pushToken: fcmToken, ...meta }).catch(() => undefined);
    }
    if (expoToken && expoToken !== fcmToken) {
      await ckcApi.registerPushToken({ pushToken: expoToken, ...meta }).catch(() => undefined);
    }
    return primaryToken;
  } catch {
    return null;
  }
}

export async function unregisterDevicePushToken(): Promise<void> {
  try {
    const token = await AsyncStorage.getItem(LAST_PUSH_TOKEN_KEY);
    await ckcApi
      .unregisterPushToken({
        pushToken: token ?? undefined,
        allDevices: !token,
      })
      .catch(() => undefined);
    await AsyncStorage.removeItem(LAST_PUSH_TOKEN_KEY).catch(() => undefined);
  } catch {
    // Ignore cleanup errors during sign-out.
  }
}

export async function getReadNotificationIds(): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(READ_IDS_KEY);
    if (!raw) return new Set();
    const list = JSON.parse(raw) as unknown;
    return Array.isArray(list) ? new Set(list.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export async function markNotificationAsRead(id: string): Promise<void> {
  const current = await getReadNotificationIds();
  current.add(id);
  try {
    await AsyncStorage.setItem(READ_IDS_KEY, JSON.stringify(Array.from(current)));
  } catch {
    // Ignore storage error.
  }
}

export async function markAllNotificationsRead(ids: string[]): Promise<void> {
  const current = await getReadNotificationIds();
  for (const id of ids) current.add(id);
  try {
    await AsyncStorage.setItem(READ_IDS_KEY, JSON.stringify(Array.from(current)));
  } catch {
    // Ignore.
  }
}
