'use client';

import { useRouter } from 'next/navigation';
import { AdminErrorState } from '@/components/admin/admin-states';

export default function AdministrationError({ reset }: { reset: () => void }) {
  const router = useRouter();

  return (
    <AdminErrorState
      title="Could not open this page"
      message="Try loading the page again."
      onRetry={() => {
        router.refresh();
        reset();
      }}
    />
  );
}
