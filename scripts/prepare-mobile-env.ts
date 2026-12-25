import {
  checkPublishableKey,
  readOrigin,
} from '../apps/mobile/src/config/public-config.js';
import { existsSync, writeFileSync } from 'node:fs';

process.loadEnvFile('apps/web/.env.local');
const url = readOrigin(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  'NEXT_PUBLIC_SUPABASE_URL',
  true,
);
const publishableKey = checkPublishableKey(
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);
if (existsSync('apps/mobile/.env.local')) {
  throw new Error(
    'apps/mobile/.env.local already exists. Review it or remove it deliberately before regenerating.',
  );
}

const contents = [
  `EXPO_PUBLIC_SUPABASE_URL=${JSON.stringify(url)}`,
  `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${JSON.stringify(publishableKey)}`,
  'EXPO_PUBLIC_API_URL=https://gera-poultry.vercel.app',
  '',
].join('\n');
writeFileSync('apps/mobile/.env.local', contents, { mode: 0o600, flag: 'wx' });
console.log(
  'Created mobile public environment for hosted Auth and shared hosted API access; no privileged secrets copied.',
);
