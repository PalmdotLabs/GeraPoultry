import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { cache } from 'react';
import type { Database } from '@poultry/types';
import { sessionContextSchema, type Session } from '@poultry/validation';
import { getSupabaseConfig } from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type AuthenticatedSession = {
  status: 'authenticated';
  session: Session;
  supabase: SupabaseClient<Database>;
};

export type SessionResolution =
  | AuthenticatedSession
  | { status: 'unauthenticated' }
  | { status: 'forbidden' };

async function resolveSession(
  supabase: SupabaseClient<Database>,
  accessToken: string,
): Promise<SessionResolution> {
  // The RPC checks the caller's token and active profile in the database.
  // Wait for Auth verification before returning any permissions to callers.
  const [{ data, error }, { data: context, error: contextError }] =
    await Promise.all([
      supabase.auth.getUser(accessToken),
      supabase.rpc('get_session_context'),
    ]);

  if (error || !data.user) {
    return { status: 'unauthenticated' };
  }

  if (contextError) {
    throw new Error('Unable to load the session context.');
  }

  if (context === null) {
    return { status: 'forbidden' };
  }

  const parsed = sessionContextSchema.safeParse(context);
  if (!parsed.success) {
    throw new Error('The session context did not match the shared contract.');
  }

  return {
    status: 'authenticated',
    supabase,
    session: {
      user: {
        id: data.user.id,
        email: data.user.email ?? null,
        displayName: parsed.data.displayName,
      },
      roles: parsed.data.roles,
      permissions: parsed.data.permissions,
    },
  };
}

// Share the verified user and current permissions across a single server render.
export const getCookieSession = cache(async (): Promise<SessionResolution> => {
  const supabase = await createSupabaseServerClient();
  // Read the cookie session only to obtain the token for Auth verification.
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) {
    return { status: 'unauthenticated' };
  }
  return resolveSession(supabase, data.session.access_token);
});

export async function getRequestSession(
  request: Request,
): Promise<SessionResolution> {
  const authorization = request.headers.get('authorization');
  if (!authorization) {
    return getCookieSession();
  }

  const match = /^Bearer\s+([^\s]+)$/i.exec(authorization.trim());
  if (!match) {
    return { status: 'unauthenticated' };
  }

  const accessToken = match[1];
  const { url, publishableKey } = getSupabaseConfig();
  const supabase = createClient<Database>(url, publishableKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
    global: {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  });

  return resolveSession(supabase, accessToken);
}
