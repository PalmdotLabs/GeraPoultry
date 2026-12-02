import { FormFeedback } from '@/components/admin/form-feedback';
import type { Metadata } from 'next';
import { AuthLayout } from '@/components/auth/auth-layout';
import { SignInForm } from '@/components/auth/sign-in-form';
import { safeLocalDestination } from '@/lib/navigation';

export const metadata: Metadata = { title: 'Sign in' };

type LoginSearchParams = {
  next?: string | string[];
  reset?: string;
  signedOut?: string;
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<LoginSearchParams>;
}) {
  const params = await searchParams;
  const next = safeLocalDestination(
    Array.isArray(params.next) ? params.next[0] : params.next,
  );

  return (
    <AuthLayout
      title="Sign in to Gera-G Eggs"
      description="Use your administrator email and password to continue."
    >
      {params.reset === 'success' ? (
        <FormFeedback tone="success"  role="status">
          Your password has been updated. Sign in with the new password.
        </FormFeedback>
      ) : null}
      {params.signedOut === '1' ? (
        <FormFeedback tone="success"  role="status">
          You have signed out.
        </FormFeedback>
      ) : null}
      <SignInForm next={next} />
    </AuthLayout>
  );
}
