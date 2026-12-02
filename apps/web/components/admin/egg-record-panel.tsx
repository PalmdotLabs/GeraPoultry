import { AdminLoadingState } from './admin-states';
import { FarmListRetry } from './farm-list-controls';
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
    <AdminPanel
      id={headingId}
      aria-labelledby={headingId ? headingId + '-label' : undefined}
    >
      <h2
        className="text-lg font-semibold tracking-tight"
        id={headingId ? headingId + '-label' : undefined}
      >
        {title}
      </h2>
      <Suspense
        fallback={
          <AdminLoadingState title={`Loading ${title.toLowerCase()}`} />
        }
      >
        {children}
      </Suspense>
    </AdminPanel>
  );
}

export function EggRecordsUnavailable() {
  return (
    <FarmListRetry
      title="Could not load these records"
      message="Try loading this section again."
    />
  );
}
