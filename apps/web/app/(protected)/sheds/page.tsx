import { Suspense } from 'react';
import { ShedWorkspace } from '@/components/admin/shed-workspace';
import { AdminLoadingState } from '@/components/admin/admin-states';
import type { ShedQuery } from '@/lib/server/shed-operations';

export const metadata = { title: 'Sheds' };

export default async function ShedsPage({
  searchParams,
}: {
  searchParams: Promise<ShedQuery>;
}) {
  const query = await searchParams;
  return (
    <Suspense fallback={<AdminLoadingState title="Loading sheds" />}>
      <ShedWorkspace query={query} />
    </Suspense>
  );
}
