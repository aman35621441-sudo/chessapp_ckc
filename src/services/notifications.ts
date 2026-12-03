import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Device from 'expo-device';
import {
  AndroidImportance,
  getPermissionsAsync,
  requestPermissionsAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { Platform } from 'react-native';

export {
  buildNotificationFeedFromPortal,
  type CkcNotificationItem,
} from '@/utils/notificationsFeed';

const READ_IDS_KEY = 'ckc.read_notifications.v1';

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
