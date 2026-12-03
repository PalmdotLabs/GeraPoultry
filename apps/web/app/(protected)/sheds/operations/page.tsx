import { Suspense } from 'react';
import { AdminLoadingState } from '@/components/admin/admin-states';
import {
  ShedActionWorkspace,
  type ShedActionQuery,
} from '@/components/admin/shed-action-workspace';

export const metadata = { title: 'Shed operations' };

export default async function ShedOperationsPage({
  searchParams,
}: {
  searchParams: Promise<ShedActionQuery>;
}) {
  const query = await searchParams;
  return (
    <Suspense fallback={<AdminLoadingState title="Loading shed operations" />}>
      <ShedActionWorkspace key={JSON.stringify(query)} query={query} />
    </Suspense>
  );
}
