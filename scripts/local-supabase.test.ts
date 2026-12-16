import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { assertLoopbackHttpUrl } from './local-supabase';

test('accepts supported local Supabase and web URLs', () => {
  for (const value of [
    'http://localhost:3000',
    'http://127.0.0.1:54321',
    'http://[::1]:3001',
  ]) {
    assert.equal(assertLoopbackHttpUrl(value, 'test URL'), value);
  }
});

test('rejects remote, non-HTTP, credential-bearing, and malformed targets before requests', () => {
  for (const value of [
    'https://localhost:3000',
    'http://example.com',
    'https://example.com',
    'http://user:password@localhost:3000',
    'http://__proto__/',
    'not-a-url',
  ]) {
    assert.throws(() => assertLoopbackHttpUrl(value, 'test URL'));
  }
});

test('local launcher clears hosted invitation and public key overrides', async (t) => {
  const temporaryDirectory = await mkdtemp(join(tmpdir(), 'local-supabase-'));
  t.after(async () => {
    await rm(temporaryDirectory, { recursive: true, force: true });
  });
  const fakeSupabase = join(temporaryDirectory, 'supabase');
  await writeFile(
    fakeSupabase,
    `#!/bin/sh\nprintf '%s' '{"API_URL":"http://127.0.0.1:54321","ANON_KEY":"local-anon-key"}'\n`,
  );
  await chmod(fakeSupabase, 0o755);

  const tsxCli = fileURLToPath(import.meta.resolve('tsx/cli'));
  const launcher = fileURLToPath(
    new URL('./with-local-supabase.ts', import.meta.url),
  );
  const childSource = `
    const observed = {};
    for (const key of [
      'NEXT_PUBLIC_SUPABASE_URL',
      'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
      'NEXT_PUBLIC_SUPABASE_ANON_KEY',
      'AUTH_INVITE_ORIGIN',
    ]) observed[key] = process.env[key];
    process.stdout.write(JSON.stringify(observed));
  `;
  const result = spawnSync(
    process.execPath,
    [tsxCli, launcher, process.execPath, '--eval', childSource],
    {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${temporaryDirectory}${delimiter}${process.env.PATH ?? ''}`,
        NEXT_PUBLIC_SUPABASE_URL: 'https://hosted-project.supabase.co',
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'hosted-publishable-key',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'hosted-anon-key',
        AUTH_INVITE_ORIGIN: 'https://gera-poultry.vercel.app',
      },
    },
  );

  assert.equal(result.status, 0, result.stderr || result.error?.message);
  assert.deepEqual(JSON.parse(result.stdout), {
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'local-anon-key',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 'local-anon-key',
    AUTH_INVITE_ORIGIN: '',
  });
});
