import * as SecureStore from 'expo-secure-store';
import { createEggRecovery } from './egg-recovery';

export const eggRecovery = createEggRecovery({
  getItemAsync: SecureStore.getItemAsync,
  setItemAsync: (key, value) =>
    SecureStore.setItemAsync(key, value, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    }),
  deleteItemAsync: SecureStore.deleteItemAsync,
});
