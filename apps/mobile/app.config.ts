import type { ConfigContext } from 'expo/config';
import { checkPublishableKey, readOrigin } from './src/config/public-config';

export default ({ config }: ConfigContext) => {
  const production = process.env.NODE_ENV === 'production';
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const auth = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const api = process.env.EXPO_PUBLIC_API_URL;
  if (production || key !== undefined) checkPublishableKey(key);
  if (production || auth !== undefined)
    readOrigin(auth, 'EXPO_PUBLIC_SUPABASE_URL', production);
  if (production || api !== undefined)
    readOrigin(api, 'EXPO_PUBLIC_API_URL', production);
  return config;
};
