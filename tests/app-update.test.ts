import assert from 'node:assert/strict';
import test from 'node:test';

import { useAppActivityStore } from '../src/state/appActivityStore.ts';
import type { AppReleasePublicInfo } from '../src/types/api.ts';
import {
  compareSemver,
  computeRolloutBucket,
  evaluateHybridUpdate,
  formatBytes,
  isValidHttpsReleaseUrl,
  type InstalledAppIdentity,
} from '../src/utils/updatePolicy.ts';

function makeInstalled(overrides: Partial<InstalledAppIdentity> = {}): InstalledAppIdentity {
  return {
    appVersion: '1.0.1',
    buildCode: 2,
    runtimeVersion: '1.0.1',
    otaUpdateId: 'ota-101-a',
    channel: 'production',
    platform: 'android',
    isPlayStoreInstall: false,
    ...overrides,
  };
}

function makeRemote(overrides: Partial<AppReleasePublicInfo> = {}): AppReleasePublicInfo {
  return {
    id: 'rel_1',
    platform: 'android',
    distributionChannel: 'production',
    appVersion: '1.0.1',
    nativeVersionCode: 2,
    runtimeVersion: '1.0.1',
    otaUpdateId: 'ota-101-a',
    updateType: 'hybrid',
    releaseNotes: 'Performance and pairing stability improvements.',
    apkDownloadUrl: 'https://releases.chessknightclub.in/android/ckc-v1.0.2.apk',
    playStoreUrl: 'https://play.google.com/store/apps/details?id=in.chessknightclub.app',
    apkChecksumSha256: 'a'.repeat(64),
    downloadSizeBytes: 42_500_000,
    minSupportedVersion: '1.0.0',
    minSupportedVersionCode: 1,
    isMandatory: false,
    maintenanceMode: false,
    maintenanceMessage: null,
    publicationStatus: 'published',
    rolloutPercentage: 100,
    publishedAtIso: '2026-12-03T12:00:00Z',
    ...overrides,
  };
}

test('compareSemver compares major.minor.patch versions accurately', () => {
  assert.equal(compareSemver('1.0.2', '1.0.1'), 1);
  assert.equal(compareSemver('1.0.1', '1.0.2'), -1);
  assert.equal(compareSemver('v1.2.0', '1.2.0'), 0);
  assert.equal(compareSemver('2.0.0', '1.99.99'), 1);
  assert.equal(compareSemver('1.0.10', '1.0.2'), 1);
});

test('isValidHttpsReleaseUrl enforces strict HTTPS scheme', () => {
  assert.equal(isValidHttpsReleaseUrl('https://releases.chessknightclub.in/app.apk'), true);
  assert.equal(isValidHttpsReleaseUrl('http://releases.chessknightclub.in/app.apk'), false);
  assert.equal(isValidHttpsReleaseUrl('javascript:alert(1)'), false);
  assert.equal(isValidHttpsReleaseUrl(''), false);
  assert.equal(isValidHttpsReleaseUrl(null), false);
});

test('formatBytes formats download sizes readably', () => {
  assert.equal(formatBytes(null), 'Unknown size');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1048576), '1.0 MB');
});

test('evaluateHybridUpdate prioritizes maintenance lock overlay', () => {
  const result = evaluateHybridUpdate({
    installed: makeInstalled(),
    remote: makeRemote({
      maintenanceMode: true,
      maintenanceMessage: 'Database upgrade in progress.',
    }),
    expoOtaAvailable: true,
  });
  assert.equal(result.action, 'maintenance');
  assert.equal(result.mandatory, true);
  assert.match(result.reason, /Database upgrade/i);
});

test('evaluateHybridUpdate blocks incompatible OTA runtime unless binary APK exists', () => {
  const otaOnlyBlocked = evaluateHybridUpdate({
    installed: makeInstalled({ runtimeVersion: '1.0.1' }),
    remote: makeRemote({
      updateType: 'ota',
      runtimeVersion: '1.1.0',
      appVersion: '1.1.0',
      nativeVersionCode: 3,
      otaUpdateId: 'ota-110',
      apkDownloadUrl: null,
    }),
    expoOtaAvailable: false,
  });
  assert.equal(otaOnlyBlocked.action, 'none');
  assert.equal(otaOnlyBlocked.incompatibleRuntimeBlocked, true);

  const otaBlockedFallbackToApk = evaluateHybridUpdate({
    installed: makeInstalled({ runtimeVersion: '1.0.1' }),
    remote: makeRemote({
      updateType: 'ota',
      runtimeVersion: '1.1.0',
      appVersion: '1.1.0',
      nativeVersionCode: 3,
      otaUpdateId: 'ota-110',
      apkDownloadUrl: 'https://releases.chessknightclub.in/android/ckc-v1.1.0.apk',
    }),
    expoOtaAvailable: false,
  });
  assert.equal(otaBlockedFallbackToApk.action, 'apk');
  assert.equal(otaBlockedFallbackToApk.incompatibleRuntimeBlocked, true);
});

test('evaluateHybridUpdate enforces mandatory minimum supported version regardless of rollout', () => {
  const result = evaluateHybridUpdate({
    installed: makeInstalled({ appVersion: '1.0.0', buildCode: 1 }),
    remote: makeRemote({
      appVersion: '1.0.2',
      nativeVersionCode: 3,
      minSupportedVersion: '1.0.1',
      minSupportedVersionCode: 2,
      rolloutPercentage: 0,
      isMandatory: false,
    }),
    expoOtaAvailable: false,
  });
  assert.equal(result.action, 'apk');
  assert.equal(result.mandatory, true);
});

test('evaluateHybridUpdate delivers OTA when native runtime matches and OTA ID advances', () => {
  const result = evaluateHybridUpdate({
    installed: makeInstalled({ otaUpdateId: 'ota-101-a' }),
    remote: makeRemote({
      updateType: 'hybrid',
      appVersion: '1.0.1',
      nativeVersionCode: 2,
      runtimeVersion: '1.0.1',
      otaUpdateId: 'ota-101-b',
    }),
    expoOtaAvailable: false,
  });
  assert.equal(result.action, 'ota');
  assert.equal(result.incompatibleRuntimeBlocked, false);
});

test('evaluateHybridUpdate routes Play Store installs to Google Play Store', () => {
  const result = evaluateHybridUpdate({
    installed: makeInstalled({ isPlayStoreInstall: true, buildCode: 2 }),
    remote: makeRemote({
      updateType: 'hybrid',
      appVersion: '1.0.2',
      nativeVersionCode: 3,
      runtimeVersion: '1.0.2',
    }),
    expoOtaAvailable: false,
  });
  assert.equal(result.action, 'play_store');
});

test('staged rollout bucketing is deterministic per device seed', () => {
  const b1 = computeRolloutBucket('device-abc');
  const b2 = computeRolloutBucket('device-abc');
  assert.equal(b1, b2);
  assert.ok(b1 >= 0 && b1 < 100);
});

test('useAppActivityStore prevents interruption across concurrent sensitive flows', () => {
  const store = useAppActivityStore.getState();
  assert.equal(store.hasActiveSensitiveWork(), false);

  store.beginOperation('tournament_registration');
  store.beginOperation('staff_result_entry');
  assert.equal(useAppActivityStore.getState().hasActiveSensitiveWork(), true);

  store.endOperation('tournament_registration');
  assert.equal(useAppActivityStore.getState().hasActiveSensitiveWork(), true);

  store.endOperation('staff_result_entry');
  assert.equal(useAppActivityStore.getState().hasActiveSensitiveWork(), false);
});
