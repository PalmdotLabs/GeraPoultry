import { checkPublishableKey, readOrigin } from './public-config';

export interface MobileEnvironment {
  supabaseUrl: string;
  supabasePublishableKey: string;
  apiUrl: string;
}

export const getMobileEnvironment = (): MobileEnvironment => {
  const production = process.env.NODE_ENV === 'production';
  return {
    supabaseUrl: readOrigin(
      process.env.EXPO_PUBLIC_SUPABASE_URL,
      'EXPO_PUBLIC_SUPABASE_URL',
      production,
    ),
    supabasePublishableKey: checkPublishableKey(
      process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    ),
    apiUrl: readOrigin(
      process.env.EXPO_PUBLIC_API_URL,
      'EXPO_PUBLIC_API_URL',
      production,
    ),
  };
};
