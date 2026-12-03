import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { ShedWorkspace } from '@/components/admin/shed-workspace';
import { AdminLoadingState } from '@/components/admin/admin-states';
import type { ShedQuery } from '@/lib/server/shed-operations';

export const metadata = { title: 'Shed details' };

export default async function ShedPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<ShedQuery>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  )
    notFound();
  return (
    <Suspense fallback={<AdminLoadingState title="Loading shed" />}>
      <ShedWorkspace id={id.toLowerCase()} query={query} />
    </Suspense>
  );
}
