import { AdminPanel } from '@/components/admin/admin-panel';
import { Suspense, type ReactNode } from 'react';

export function EggRecordPanel({
  title,
  headingId,
  children,
}: {
  title: string;
  headingId?: string;
  children: ReactNode;
}) {
  return (
    <AdminPanel >
      <h2 className="text-lg font-semibold tracking-tight" id={headingId}>{title}</h2>
      <Suspense fallback={<p role="status">Loading…</p>}>{children}</Suspense>
    </AdminPanel>
  );
}

export function EggRecordsUnavailable() {
  return <p role="alert">Could not load these records. Reload to try again.</p>;
}
