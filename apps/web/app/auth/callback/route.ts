import { safeLocalDestination } from '@/lib/navigation';
import { verifyAuthCallback } from '@/lib/auth-callback';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const destination = safeLocalDestination(
    url.searchParams.get('next'),
    '/reset-password',
  );

  const supabase = await createSupabaseServerClient();
  let verified = false;
  try {
    verified = await verifyAuthCallback(url.searchParams, supabase.auth);
  } catch {
    // Auth transport failures must not leak callback credentials or claim success.
  }
  // Keep the callback cookie on the browser's host even when Next normalizes loopback.
  return new Response(null, {
    status: 303,
    headers: {
      Location: verified ? destination : '/reset-password?error=recovery',
      'Cache-Control': 'private, no-store',
      'Referrer-Policy': 'no-referrer',
    },
  });
}
