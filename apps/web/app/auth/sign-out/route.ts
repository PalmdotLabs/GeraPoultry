import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function POST() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut({ scope: 'local' });
  return new Response(null, {
    status: 303,
    headers: {
      Location: '/login?signedOut=1',
      'Cache-Control': 'private, no-store',
    },
  });
}
