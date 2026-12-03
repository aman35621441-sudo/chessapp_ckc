import { create } from 'zustand';

interface AppActivityState {
  activeOperations: Record<string, number>;
  beginOperation: (operationKey: string) => void;
  endOperation: (operationKey: string) => void;
  hasActiveSensitiveWork: () => boolean;
}

/**
 * Tracks active sensitive workflows (payments, registration/profile submissions,
 * staff result entry) so automatic/forced app reloads never interrupt in-flight work.
 */
export const useAppActivityStore = create<AppActivityState>((set, get) => ({
  activeOperations: {},

  beginOperation: (operationKey) => {
    set((state) => ({
      activeOperations: {
        ...state.activeOperations,
        [operationKey]: (state.activeOperations[operationKey] ?? 0) + 1,
      },
    }));
  },

  endOperation: (operationKey) => {
    set((state) => {
      const nextCount = (state.activeOperations[operationKey] ?? 1) - 1;
      const copy = { ...state.activeOperations };
      if (nextCount <= 0) {
        delete copy[operationKey];
      } else {
        copy[operationKey] = nextCount;
      }
      return { activeOperations: copy };
    });
  },

  hasActiveSensitiveWork: () => Object.keys(get().activeOperations).length > 0,
}));
