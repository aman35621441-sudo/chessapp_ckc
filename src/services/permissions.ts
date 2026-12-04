import { AudioModule } from 'expo-audio';
import { Camera } from 'expo-camera';
import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';

export type CkcPermissionKind = 'notifications' | 'camera' | 'microphone';
export type CkcPermissionState = 'granted' | 'denied' | 'blocked' | 'undetermined';

export interface PermissionSummary {
  notifications: CkcPermissionState;
  camera: CkcPermissionState;
  microphone: CkcPermissionState;
}

function mapStatus(granted: boolean, canAskAgain: boolean, rawStatus: string): CkcPermissionState {
  if (granted || rawStatus === 'granted') return 'granted';
  if (rawStatus === 'undetermined') return 'undetermined';
  return canAskAgain ? 'denied' : 'blocked';
}

export async function getAllPermissionsStatus(): Promise<PermissionSummary> {
  const [notif, cam, mic] = await Promise.all([
    Notifications.getPermissionsAsync().catch(() => ({
      granted: false,
      canAskAgain: true,
      status: 'undetermined',
    })),
    Camera.getCameraPermissionsAsync().catch(() => ({
      granted: false,
      canAskAgain: true,
      status: 'undetermined',
    })),
    AudioModule.getRecordingPermissionsAsync().catch(() => ({
      granted: false,
      canAskAgain: true,
      status: 'undetermined',
    })),
  ]);

  return {
    notifications: mapStatus(Boolean(notif.granted), notif.canAskAgain ?? true, String(notif.status)),
    camera: mapStatus(Boolean(cam.granted), cam.canAskAgain ?? true, String(cam.status)),
    microphone: mapStatus(Boolean(mic.granted), mic.canAskAgain ?? true, String(mic.status)),
  };
}

export async function requestCkcPermission(kind: CkcPermissionKind): Promise<CkcPermissionState> {
  if (kind === 'notifications') {
    const cur = await Notifications.getPermissionsAsync();
    if (cur.granted) return 'granted';
    if (!cur.canAskAgain) return 'blocked';
    const res = await Notifications.requestPermissionsAsync();
    return mapStatus(Boolean(res.granted), res.canAskAgain ?? false, String(res.status));
  }

  if (kind === 'camera') {
    const cur = await Camera.getCameraPermissionsAsync();
    if (cur.granted) return 'granted';
    if (!cur.canAskAgain) return 'blocked';
    const res = await Camera.requestCameraPermissionsAsync();
    return mapStatus(Boolean(res.granted), res.canAskAgain ?? false, String(res.status));
  }

  const cur = await AudioModule.getRecordingPermissionsAsync();
  if (cur.granted) return 'granted';
  if (!cur.canAskAgain) return 'blocked';
  const res = await AudioModule.requestRecordingPermissionsAsync();
  return mapStatus(Boolean(res.granted), res.canAskAgain ?? false, String(res.status));
}

export async function openAppPermissionSettings(): Promise<void> {
  if (Platform.OS === 'ios') {
    await Linking.openURL('app-settings:');
    return;
  }
  await Linking.openSettings();
}
