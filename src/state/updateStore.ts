import { Linking } from 'react-native';
import { create } from 'zustand';

import { ckcApi } from '@/services/apiClient';
import {
  checkForHybridUpdate,
  checkOtaApplySuccess,
  dismissOptionalUpdateKey,
  downloadAndApplyOtaUpdate,
  downloadAndInstallApkUpdate,
  getDismissedUpdateKey,
  getInstalledAppIdentity,
  getLastCheckTimestamp,
} from '@/services/appUpdate';
import { useAppActivityStore } from '@/state/appActivityStore';
import type { InstalledAppIdentity, UpdateEvaluationResult } from '@/utils/updatePolicy';

export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'installing'
  | 'deferred'
  | 'error'
  | 'up_to_date';

interface UpdateStoreState {
  installed: InstalledAppIdentity | null;
  evaluation: UpdateEvaluationResult | null;
  phase: UpdatePhase;
  progress: number;
  statusMessage: string | null;
  errorMessage: string | null;
  lastCheckedAtIso: string | null;
  modalVisible: boolean;
  sessionDismissedKey: string | null;
  lastOtaAppliedBanner: string | null;

  hydrateMeta: () => Promise<void>;
  checkNow: (options?: { manual?: boolean }) => Promise<void>;
  startUpdateFlow: () => Promise<void>;
  dismissOptional: () => Promise<void>;
  clearOtaBanner: () => void;
}

const MIN_FOREGROUND_INTERVAL_MS = 5 * 60 * 1000;
let lastForegroundAttemptMs = 0;

export const useUpdateStore = create<UpdateStoreState>((set, get) => ({
  installed: null,
  evaluation: null,
  phase: 'idle',
  progress: 0,
  statusMessage: null,
  errorMessage: null,
  lastCheckedAtIso: null,
  modalVisible: false,
  sessionDismissedKey: null,
  lastOtaAppliedBanner: null,

  hydrateMeta: async () => {
    const [installed, lastCheck, otaAppliedId] = await Promise.all([
      getInstalledAppIdentity(),
      getLastCheckTimestamp(),
      checkOtaApplySuccess(),
    ]);
    set({
      installed,
      lastCheckedAtIso: lastCheck,
      ...(otaAppliedId ? { lastOtaAppliedBanner: otaAppliedId } : {}),
    });
  },

  checkNow: async (options = {}) => {
    const manual = Boolean(options.manual);
    const inMaintenanceLock = get().evaluation?.action === 'maintenance';
    const now = Date.now();
    if (
      !manual &&
      !inMaintenanceLock &&
      now - lastForegroundAttemptMs < MIN_FOREGROUND_INTERVAL_MS
    ) {
      return;
    }
    lastForegroundAttemptMs = now;

    if (manual) {
      set({ phase: 'checking', errorMessage: null, statusMessage: 'Checking for updates...' });
    }

    try {
      const result = await checkForHybridUpdate();
      const target = result.evaluation.targetRelease;
      const releaseKey = target
        ? `${target.id}:${target.appVersion}:${target.nativeVersionCode}:${target.otaUpdateId ?? ''}`
        : `ota:${result.installed.runtimeVersion}`;

      const persistedDismissed = await getDismissedUpdateKey();
      const alreadyDismissed =
        !manual &&
        !result.evaluation.mandatory &&
        (get().sessionDismissedKey === releaseKey || persistedDismissed === releaseKey);

      const hasActionable = result.evaluation.action !== 'none';

      set({
        installed: result.installed,
        evaluation: result.evaluation,
        lastCheckedAtIso: result.checkedAtIso,
        phase: hasActionable ? 'available' : 'up_to_date',
        statusMessage: result.evaluation.reason,
        errorMessage: null,
        modalVisible: hasActionable && !alreadyDismissed,
      });
    } catch (err) {
      if (manual) {
        set({
          phase: 'error',
          errorMessage:
            err instanceof Error ? err.message : 'Unable to check for updates right now.',
        });
      }
    }
  },

  startUpdateFlow: async () => {
    const { evaluation, installed } = get();
    if (!evaluation || evaluation.action === 'none' || evaluation.action === 'maintenance') {
      return;
    }

    if (useAppActivityStore.getState().hasActiveSensitiveWork()) {
      set({
        phase: 'deferred',
        statusMessage:
          'Active payment or form submission detected. Update will resume once finished.',
      });
      return;
    }

    set({ phase: 'downloading', progress: 0, errorMessage: null });

    try {
      if (evaluation.action === 'play_store') {
        const storeUrl =
          evaluation.targetRelease?.playStoreUrl ||
          'https://play.google.com/store/apps/details?id=in.chessknightclub.app';
        await Linking.openURL(storeUrl);
        set({ phase: 'installing', statusMessage: 'Opened Play Store update page.' });
        return;
      }

      if (evaluation.action === 'apk' && evaluation.targetRelease) {
        ckcApi
          .reportAppUpdateEvent({
            releaseId: evaluation.targetRelease.id,
            platform: installed?.platform ?? 'android',
            distributionChannel: installed?.channel ?? 'production',
            installedVersion: installed?.appVersion ?? '1.0.1',
            installedVersionCode: installed?.buildCode ?? 2,
            eventType: 'download_started',
          })
          .catch(() => undefined);

        set({ statusMessage: 'Downloading signed APK package...' });
        await downloadAndInstallApkUpdate(evaluation.targetRelease, (ratio) => {
          set({ progress: ratio });
        });

        set({
          phase: 'installing',
          progress: 1,
          statusMessage: 'Confirm installation on Android prompt to complete upgrade.',
        });
        ckcApi
          .reportAppUpdateEvent({
            releaseId: evaluation.targetRelease.id,
            platform: installed?.platform ?? 'android',
            distributionChannel: installed?.channel ?? 'production',
            installedVersion: installed?.appVersion ?? '1.0.1',
            installedVersionCode: installed?.buildCode ?? 2,
            eventType: 'install_launched',
          })
          .catch(() => undefined);
        return;
      }

      if (evaluation.action === 'ota') {
        const res = await downloadAndApplyOtaUpdate((msg) =>
          set({ statusMessage: msg }),
        );
        if (res.deferredForActiveWork) {
          set({
            phase: 'deferred',
            statusMessage:
              'Update downloaded and ready. Restart paused until your active task finishes.',
          });
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Update download failed.';
      set({ phase: 'error', errorMessage: msg });
      if (installed) {
        ckcApi
          .reportAppUpdateEvent({
            releaseId: evaluation.targetRelease?.id,
            platform: installed.platform,
            distributionChannel: installed.channel,
            installedVersion: installed.appVersion,
            installedVersionCode: installed.buildCode,
            eventType: 'error',
            detail: msg.slice(0, 180),
          })
          .catch(() => undefined);
      }
    }
  },

  dismissOptional: async () => {
    const { evaluation, installed } = get();
    if (evaluation?.mandatory) return;
    const target = evaluation?.targetRelease;
    const releaseKey = target
      ? `${target.id}:${target.appVersion}:${target.nativeVersionCode}:${target.otaUpdateId ?? ''}`
      : `ota:${installed?.runtimeVersion ?? ''}`;
    await dismissOptionalUpdateKey(releaseKey);
    set({
      modalVisible: false,
      sessionDismissedKey: releaseKey,
    });
  },

  clearOtaBanner: () => set({ lastOtaAppliedBanner: null }),
}));
