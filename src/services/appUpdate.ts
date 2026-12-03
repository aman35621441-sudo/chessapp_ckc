import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Updates from 'expo-updates';
import { Linking, Platform } from 'react-native';

import { ckcApi } from '@/services/apiClient';
import { useAppActivityStore } from '@/state/appActivityStore';
import type { AppReleasePublicInfo, AppUpdateManifest } from '@/types/api';
import {
  evaluateHybridUpdate,
  type InstalledAppIdentity,
  isValidHttpsReleaseUrl,
  type UpdateEvaluationResult,
} from '@/utils/updatePolicy';

const LAST_CHECK_KEY = 'ckc.update.last_check_iso.v1';
const DISMISSED_VERSION_KEY = 'ckc.update.dismissed_key.v1';
const CACHED_MANDATORY_KEY = 'ckc.update.mandatory_lock.v1';
const LAST_APPLIED_OTA_KEY = 'ckc.update.last_ota_id.v1';

const FLAG_GRANT_READ_URI_PERMISSION = 1;
const FLAG_ACTIVITY_NEW_TASK = 0x10000000;

export async function getInstalledAppIdentity(): Promise<InstalledAppIdentity> {
  const platform: 'android' | 'ios' = Platform.OS === 'ios' ? 'ios' : 'android';
  const appVersion =
    Application.nativeApplicationVersion ||
    Constants.expoConfig?.version ||
    '1.0.1';
  const buildFromNative = Application.nativeBuildVersion
    ? Number.parseInt(Application.nativeBuildVersion, 10)
    : NaN;
  const buildCode =
    Number.isFinite(buildFromNative) && buildFromNative > 0
      ? buildFromNative
      : (Constants.expoConfig?.android?.versionCode ?? 2);

  const envChannel =
    typeof process !== 'undefined' ? process.env?.EXPO_PUBLIC_APP_CHANNEL : undefined;
  const rawChannel = (Updates.channel || envChannel || 'production').toLowerCase();
  const channel: InstalledAppIdentity['channel'] =
    rawChannel === 'preview' || rawChannel === 'development' ? rawChannel : 'production';

  const runtimeVersion = Updates.runtimeVersion || appVersion;
  let isPlayStoreInstall = false;
  if (platform === 'android') {
    try {
      const ref = await Application.getInstallReferrerAsync();
      isPlayStoreInstall = Boolean(ref && ref.toLowerCase().includes('play'));
    } catch {
      isPlayStoreInstall = false;
    }
  }

  return {
    appVersion,
    buildCode,
    runtimeVersion,
    otaUpdateId: Updates.updateId ?? null,
    channel,
    platform,
    isPlayStoreInstall,
  };
}

function manifestToPublicRelease(
  manifest: AppUpdateManifest,
  installed: InstalledAppIdentity,
): AppReleasePublicInfo {
  const notes = Array.isArray(manifest.releaseNotes)
    ? manifest.releaseNotes.join('\n')
    : (manifest.releaseNotes ?? '');
  return {
    id: `cfg_${manifest.latestVersion}_${manifest.latestBuildCode ?? 0}`,
    platform: installed.platform,
    distributionChannel: installed.channel,
    appVersion: manifest.latestVersion,
    nativeVersionCode: manifest.latestBuildCode ?? installed.buildCode,
    runtimeVersion: installed.runtimeVersion,
    updateType: manifest.playStoreUrl ? 'play_store' : 'apk',
    releaseNotes: notes,
    apkDownloadUrl: manifest.apkDownloadUrl ?? null,
    playStoreUrl: manifest.playStoreUrl ?? null,
    minSupportedVersion: manifest.minSupportedVersion ?? '1.0.0',
    minSupportedVersionCode: manifest.minSupportedBuildCode ?? 1,
    isMandatory: Boolean(manifest.forceUpdate),
    maintenanceMode: false,
    publicationStatus: 'published',
    rolloutPercentage: 100,
    publishedAtIso: manifest.publishedAtIso ?? null,
  };
}

async function fetchRemoteReleaseMetadata(
  installed: InstalledAppIdentity,
): Promise<AppReleasePublicInfo | null> {
  try {
    const res = await ckcApi.getLatestAppRelease({
      platform: installed.platform,
      channel: installed.channel,
      version: installed.appVersion,
      buildCode: installed.buildCode,
      runtimeVersion: installed.runtimeVersion,
    });
    if (res.release) {
      return res.release;
    }
  } catch {
    // Fall through cleanly to optional site-config / override manifest URL.
  }

  // Fallback 1: optional override URL from .env
  const overrideUrl =
    typeof process !== 'undefined' ? process.env?.EXPO_PUBLIC_UPDATE_MANIFEST_URL : undefined;
  if (overrideUrl && isValidHttpsReleaseUrl(overrideUrl)) {
    try {
      const resp = await fetch(overrideUrl, { headers: { Accept: 'application/json' } });
      if (resp.ok) {
        const json = (await resp.json()) as AppUpdateManifest;
        if (json?.latestVersion) {
          return manifestToPublicRelease(json, installed);
        }
      }
    } catch {
      // Ignore unreachable override URL cleanly.
    }
  }

  // Fallback 2: optional mobileApp block in /api/site-config CMS
  try {
    const cfg = await ckcApi.getSiteConfig();
    if (cfg.config?.mobileApp?.latestVersion) {
      return manifestToPublicRelease(cfg.config.mobileApp, installed);
    }
  } catch {
    // Offline or temporarily unreachable: never block normal startup.
  }

  return null;
}

export async function getLastCheckTimestamp(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(LAST_CHECK_KEY);
  } catch {
    return null;
  }
}

export async function dismissOptionalUpdateKey(key: string): Promise<void> {
  try {
    await AsyncStorage.setItem(DISMISSED_VERSION_KEY, key);
  } catch {
    // Non-fatal.
  }
}

export async function getDismissedUpdateKey(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(DISMISSED_VERSION_KEY);
  } catch {
    return null;
  }
}

export async function checkOtaApplySuccess(): Promise<string | null> {
  try {
    const currentId = Updates.updateId;
    if (!currentId || Updates.isEmbeddedLaunch) return null;
    const prevId = await AsyncStorage.getItem(LAST_APPLIED_OTA_KEY);
    if (prevId && prevId !== currentId) {
      await AsyncStorage.setItem(LAST_APPLIED_OTA_KEY, currentId);
      return currentId;
    }
    if (!prevId) {
      await AsyncStorage.setItem(LAST_APPLIED_OTA_KEY, currentId);
    }
    return null;
  } catch {
    return null;
  }
}

export interface FullUpdateCheckResult {
  installed: InstalledAppIdentity;
  evaluation: UpdateEvaluationResult;
  checkedAtIso: string;
  offlineOrUnavailable: boolean;
}

export async function checkForHybridUpdate(): Promise<FullUpdateCheckResult> {
  const installed = await getInstalledAppIdentity();
  const checkedAtIso = new Date().toISOString();
  await AsyncStorage.setItem(LAST_CHECK_KEY, checkedAtIso).catch(() => undefined);

  let expoOtaAvailable = false;
  let expoOtaUpdateId: string | null = null;
  if (Updates.isEnabled && !__DEV__) {
    try {
      const check = await Updates.checkForUpdateAsync();
      expoOtaAvailable = check.isAvailable;
      if (check.isAvailable && check.manifest && 'id' in check.manifest) {
        expoOtaUpdateId = String(check.manifest.id);
      }
    } catch {
      // Safe fallback when running without EAS Update host configured or offline.
    }
  }

  let remote: AppReleasePublicInfo | null = null;
  let offlineOrUnavailable = false;
  try {
    remote = await fetchRemoteReleaseMetadata(installed);
  } catch {
    offlineOrUnavailable = true;
  }

  // Persist / read cached mandatory compatibility lock ONLY when offline;
  // if backend responds cleanly online without maintenance/mandatory lock, clear it.
  if (!offlineOrUnavailable) {
    if (remote && (remote.isMandatory || remote.maintenanceMode)) {
      await AsyncStorage.setItem(
        CACHED_MANDATORY_KEY,
        JSON.stringify(remote),
      ).catch(() => undefined);
    } else {
      await AsyncStorage.removeItem(CACHED_MANDATORY_KEY).catch(() => undefined);
    }
  } else if (!remote) {
    try {
      const cachedRaw = await AsyncStorage.getItem(CACHED_MANDATORY_KEY);
      if (cachedRaw) {
        remote = JSON.parse(cachedRaw) as AppReleasePublicInfo;
      }
    } catch {
      // Ignore corrupt cache.
    }
  }

  let rolloutSeed = `${installed.platform}:${installed.appVersion}`;
  if (installed.platform === 'android') {
    try {
      rolloutSeed = Application.getAndroidId() || rolloutSeed;
    } catch {
      // Non-fatal.
    }
  }

  const evaluation = evaluateHybridUpdate({
    installed,
    remote,
    expoOtaAvailable,
    expoOtaUpdateId,
    rolloutSeed,
  });

  ckcApi
    .reportAppUpdateEvent({
      releaseId: evaluation.targetRelease?.id,
      platform: installed.platform,
      distributionChannel: installed.channel,
      installedVersion: installed.appVersion,
      installedVersionCode: installed.buildCode,
      runtimeVersion: installed.runtimeVersion,
      otaUpdateId: installed.otaUpdateId,
      eventType: 'check',
      detail: evaluation.action,
    })
    .catch(() => undefined);

  return {
    installed,
    evaluation,
    checkedAtIso,
    offlineOrUnavailable,
  };
}

export async function downloadAndInstallApkUpdate(
  release: AppReleasePublicInfo,
  onProgress: (ratio: number) => void,
): Promise<void> {
  if (!isValidHttpsReleaseUrl(release.apkDownloadUrl)) {
    throw new Error('Release APK URL is missing or does not use secure HTTPS.');
  }

  if (Platform.OS !== 'android') {
    await Linking.openURL(release.apkDownloadUrl!);
    return;
  }

  const dest = new File(Paths.cache, `ckc-release-v${release.appVersion}.apk`);
  if (dest.exists) {
    try {
      dest.delete();
    } catch {
      // Overwrite / recreate below if deletion fails.
    }
  }
  const task = File.createDownloadTask(release.apkDownloadUrl!, dest, {
    onProgress: ({ bytesWritten, totalBytes }) => {
      if (totalBytes > 0) {
        onProgress(Math.max(0, Math.min(1, bytesWritten / totalBytes)));
      }
    },
  });

  const downloaded = await task.downloadAsync();
  if (!downloaded || !dest.exists || dest.size <= 0) {
    throw new Error('Downloaded APK archive could not be verified on device.');
  }

  if (release.apkChecksumSha256?.trim()) {
    const computed = (await dest.digest('SHA-256')).toLowerCase();
    const expected = release.apkChecksumSha256.trim().toLowerCase();
    if (computed !== expected) {
      try {
        dest.delete();
      } catch {
        // Ignore cleanup failure.
      }
      throw new Error('Security check failed: downloaded APK checksum does not match published release.');
    }
  }

  // Launch official Android package installation confirmation dialog cleanly.
  const uri = dest.contentUri;
  try {
    await IntentLauncher.startActivityAsync('android.intent.action.INSTALL_PACKAGE', {
      data: uri,
      type: 'application/vnd.android.package-archive',
      flags: FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK,
    });
  } catch {
    try {
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: uri,
        type: 'application/vnd.android.package-archive',
        flags: FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK,
      });
    } catch {
      await Linking.openURL(release.apkDownloadUrl!);
    }
  }
}

export async function downloadAndApplyOtaUpdate(
  onStatus: (status: string) => void,
): Promise<{ applied: boolean; deferredForActiveWork: boolean }> {
  if (!Updates.isEnabled || __DEV__) {
    throw new Error('Over-the-Air updates are only active inside standalone EAS builds.');
  }

  onStatus('Downloading update bundle...');
  const fetchResult = await Updates.fetchUpdateAsync();
  if (!fetchResult.isNew) {
    return { applied: false, deferredForActiveWork: false };
  }

  if (useAppActivityStore.getState().hasActiveSensitiveWork()) {
    return { applied: false, deferredForActiveWork: true };
  }

  if (fetchResult.manifest && 'id' in fetchResult.manifest) {
    await AsyncStorage.setItem(LAST_APPLIED_OTA_KEY, String(fetchResult.manifest.id)).catch(
      () => undefined,
    );
  }

  onStatus('Restarting with latest version...');
  await Updates.reloadAsync();
  return { applied: true, deferredForActiveWork: false };
}
