import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AdministrativeHttpError,
  configuredAppOrigin,
  configuredInviteRedirect,
  inviteAdministrativeAuthUser,
  requireSameOrigin,
} from './admin-api';

function invitationRequest(origin?: string) {
  return new Request('http://127.0.0.1:3000/api/v1/users', {
    method: 'POST',
    headers: origin === undefined ? {} : { Origin: origin },
  });
}

function assertForbidden(origin?: string) {
  assert.throws(
    () => requireSameOrigin(invitationRequest(origin)),
    (error) => error instanceof AdministrativeHttpError && error.status === 403,
  );
}

test('administrative cookie mutations check the browser origin independently of invitations', (t) => {
  const env: NodeJS.Dict<string> = process.env;
  const original = {
    NODE_ENV: env.NODE_ENV,
    APP_ORIGIN: env.APP_ORIGIN,
    AUTH_INVITE_ORIGIN: env.AUTH_INVITE_ORIGIN,
  };
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete env[key];
      else env[key] = value;
    }
  });

  env.NODE_ENV = 'development';
  delete env.APP_ORIGIN;
  delete env.AUTH_INVITE_ORIGIN;
  requireSameOrigin(invitationRequest('http://localhost:3000'));
  requireSameOrigin(invitationRequest('http://127.0.0.1:3000'));
  assert.equal(configuredAppOrigin(), 'http://localhost:3000');
  assert.equal(
    configuredInviteRedirect(),
    'http://localhost:3000/auth/callback?next=/reset-password',
  );
  env.AUTH_INVITE_ORIGIN = 'https://gera-poultry.vercel.app';
  assert.equal(
    configuredInviteRedirect(),
    'https://gera-poultry.vercel.app/auth/callback?next=/reset-password',
  );
  requireSameOrigin(invitationRequest('http://127.0.0.1:3000'));
  assertForbidden('https://gera-poultry.vercel.app');
  env.AUTH_INVITE_ORIGIN = 'http://localhost:3000';
  assert.throws(configuredInviteRedirect, /AUTH_INVITE_ORIGIN.*HTTPS/);
  assertForbidden('http://localhost:3001');
  assertForbidden('https://127.0.0.1:3000');
  assertForbidden('https://admin.example.com');
  assertForbidden('null');
  assertForbidden();

  env.APP_ORIGIN = 'http://127.0.0.1:3100';
  requireSameOrigin(invitationRequest('http://localhost:3100'));
  assertForbidden('http://localhost:3000');
  assert.equal(configuredAppOrigin(), 'http://127.0.0.1:3100');

  env.APP_ORIGIN = 'https://admin.example.com';
  requireSameOrigin(invitationRequest('https://admin.example.com'));
  assertForbidden('http://localhost:3000');

  env.NODE_ENV = 'production';
  env.APP_ORIGIN = 'http://localhost:3000';
  requireSameOrigin(invitationRequest('http://localhost:3000'));
  assertForbidden('http://127.0.0.1:3000');
});

test('administrative invitation forwards the configured redirect to Auth', async (t) => {
  const env: NodeJS.Dict<string> = process.env;
  const original = {
    APP_ORIGIN: env.APP_ORIGIN,
    AUTH_INVITE_ORIGIN: env.AUTH_INVITE_ORIGIN,
  };
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete env[key];
      else env[key] = value;
    }
  });

  env.APP_ORIGIN = 'http://localhost:3000';
  env.AUTH_INVITE_ORIGIN = 'https://gera-poultry.vercel.app';

  const inviteUserByEmail = t.mock.fn(async () => ({}));
  const authClient = {
    auth: { admin: { inviteUserByEmail } },
  } as unknown as Parameters<typeof inviteAdministrativeAuthUser>[0];
  await inviteAdministrativeAuthUser(
    authClient,
    'invited.user@example.com',
    'Invited User',
  );

  assert.deepEqual(inviteUserByEmail.mock.calls[0]?.arguments, [
    'invited.user@example.com',
    {
      data: { display_name: 'Invited User' },
      redirectTo:
        'https://gera-poultry.vercel.app/auth/callback?next=/reset-password',
    },
  ]);
  assert.equal(inviteUserByEmail.mock.callCount(), 1);
});
