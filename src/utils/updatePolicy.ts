import type { AppReleasePublicInfo } from '@/types/api';

export interface InstalledAppIdentity {
  appVersion: string;
  buildCode: number;
  runtimeVersion: string;
  otaUpdateId: string | null;
  channel: 'production' | 'preview' | 'development';
  platform: 'android' | 'ios';
  isPlayStoreInstall?: boolean;
}

export interface UpdateEvaluationResult {
  action: 'none' | 'ota' | 'apk' | 'play_store' | 'maintenance';
  mandatory: boolean;
  reason: string;
  targetRelease: AppReleasePublicInfo | null;
  incompatibleRuntimeBlocked: boolean;
}

export function compareSemver(a: string, b: string): number {
  const clean = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      ?.split('.')
      .map((n) => {
        const parsed = Number.parseInt(n, 10);
        return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
      }) ?? [0];

  const pa = clean(a);
  const pb = clean(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i += 1) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function formatBytes(bytes?: number | null): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) {
    return 'Unknown size';
  }
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${value.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

/**
 * Deterministic 0..99 rollout bucket computed from an install ID so staged rollouts
 * stay consistent per device without flipping back and forth across checks.
 */
export function computeRolloutBucket(deviceSeed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < deviceSeed.length; i += 1) {
    hash ^= deviceSeed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 100;
}

export function isValidHttpsReleaseUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function evaluateHybridUpdate(params: {
  installed: InstalledAppIdentity;
  remote: AppReleasePublicInfo | null;
  expoOtaAvailable: boolean;
  expoOtaUpdateId?: string | null;
  rolloutSeed?: string;
}): UpdateEvaluationResult {
  const { installed, remote, expoOtaAvailable, expoOtaUpdateId, rolloutSeed } = params;

  if (remote?.maintenanceMode) {
    return {
      action: 'maintenance',
      mandatory: true,
      reason: remote.maintenanceMessage || 'Mobile services are temporarily paused for an upgrade.',
      targetRelease: remote,
      incompatibleRuntimeBlocked: false,
    };
  }

  // Native Play Store / Expo OTA runtime-only check if backend has no active release row
  if (!remote) {
    if (
      expoOtaAvailable &&
      (!expoOtaUpdateId || expoOtaUpdateId !== installed.otaUpdateId)
    ) {
      return {
        action: 'ota',
        mandatory: false,
        reason: 'Over-the-air JavaScript and UI update available.',
        targetRelease: null,
        incompatibleRuntimeBlocked: false,
      };
    }
    return {
      action: 'none',
      mandatory: false,
      reason: 'Application is up to date.',
      targetRelease: null,
      incompatibleRuntimeBlocked: false,
    };
  }

  // Enforce mandatory minimum supported binary version regardless of rollout percentage
  const belowMinVersion =
    Boolean(remote.minSupportedVersion) &&
    compareSemver(installed.appVersion, remote.minSupportedVersion!) < 0;
  const belowMinBuild =
    typeof remote.minSupportedVersionCode === 'number' &&
    installed.buildCode < remote.minSupportedVersionCode;
  const mandatoryDueToCompat = belowMinVersion || belowMinBuild;
  const isMandatory = Boolean(remote.isMandatory || mandatoryDueToCompat);

  // Staged rollout gating (bypassed only when device is below mandatory min supported version)
  const rolloutPct = remote.rolloutPercentage ?? 100;
  if (!mandatoryDueToCompat && rolloutPct < 100) {
    const bucket = computeRolloutBucket(rolloutSeed || `${installed.platform}:${installed.appVersion}`);
    if (bucket >= rolloutPct) {
      return {
        action: 'none',
        mandatory: false,
        reason: `Held for staged rollout (${rolloutPct}% active).`,
        targetRelease: null,
        incompatibleRuntimeBlocked: false,
      };
    }
  }

  const runtimeMatches =
    !remote.runtimeVersion || remote.runtimeVersion === installed.runtimeVersion;

  const hasNewerBinary =
    remote.nativeVersionCode > installed.buildCode ||
    compareSemver(remote.appVersion, installed.appVersion) > 0;

  const hasNewerOta =
    runtimeMatches &&
    ((Boolean(remote.otaUpdateId) &&
      remote.otaUpdateId !== installed.otaUpdateId) ||
      expoOtaAvailable);

  // Guard: never deliver an incompatible native/runtime release via OTA
  if (remote.updateType === 'ota' && !runtimeMatches) {
    if (remote.apkDownloadUrl && isValidHttpsReleaseUrl(remote.apkDownloadUrl)) {
      return {
        action: installed.isPlayStoreInstall ? 'play_store' : 'apk',
        mandatory: isMandatory,
        reason: 'Native runtime changed; binary update required instead of OTA.',
        targetRelease: remote,
        incompatibleRuntimeBlocked: true,
      };
    }
    return {
      action: 'none',
      mandatory: false,
      reason: 'Remote OTA update targets an incompatible native runtime version.',
      targetRelease: remote,
      incompatibleRuntimeBlocked: true,
    };
  }

  if (remote.updateType === 'play_store' && (hasNewerBinary || mandatoryDueToCompat)) {
    return {
      action: 'play_store',
      mandatory: isMandatory,
      reason: 'Google Play Store update available.',
      targetRelease: remote,
      incompatibleRuntimeBlocked: false,
    };
  }

  if (
    (remote.updateType === 'apk' || (remote.updateType === 'hybrid' && (!runtimeMatches || hasNewerBinary))) &&
    (hasNewerBinary || mandatoryDueToCompat)
  ) {
    if (installed.isPlayStoreInstall && remote.playStoreUrl) {
      return {
        action: 'play_store',
        mandatory: isMandatory,
        reason: 'Play Store release available for newer native build.',
        targetRelease: remote,
        incompatibleRuntimeBlocked: false,
      };
    }
    if (isValidHttpsReleaseUrl(remote.apkDownloadUrl)) {
      return {
        action: 'apk',
        mandatory: isMandatory,
        reason: 'Signed APK update available.',
        targetRelease: remote,
        incompatibleRuntimeBlocked: false,
      };
    }
  }

  if ((remote.updateType === 'ota' || remote.updateType === 'hybrid') && hasNewerOta) {
    return {
      action: 'ota',
      mandatory: isMandatory,
      reason: 'Compatible Over-the-Air update available.',
      targetRelease: remote,
      incompatibleRuntimeBlocked: false,
    };
  }

  return {
    action: 'none',
    mandatory: false,
    reason: 'Installed release is already current.',
    targetRelease: remote,
    incompatibleRuntimeBlocked: false,
  };
}
