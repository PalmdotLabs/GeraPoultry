import { financeRecovery } from '../farm/finance-recovery';
import * as SecureStore from 'expo-secure-store';
import { operationRecovery } from '../farm/operation-recovery';
import { farmRecovery } from '../farm/farm-recovery';
import type { SecureKeyValueStore } from '../auth/secure-session-storage';

const storage: SecureKeyValueStore = {
  getItemAsync: SecureStore.getItemAsync,
  setItemAsync: (key, value) =>
    SecureStore.setItemAsync(key, value, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    }),
  deleteItemAsync: SecureStore.deleteItemAsync,
};
export const financeJobs = financeRecovery(storage);
export const operations = operationRecovery(storage);
export const farmJobs = farmRecovery(storage);
