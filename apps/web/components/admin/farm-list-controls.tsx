'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AdminErrorState, AdminLoadingState } from './admin-states';
import { Pagination } from './pagination';

export function FarmListRetry({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return pending ? (
    <AdminLoadingState />
  ) : (
    <AdminErrorState
      title={title}
      message={message}
      onRetry={() => startTransition(() => router.refresh())}
    />
  );
}

export function FarmListPagination({
  path,
  label,
  page,
  perPage,
  total,
}: {
  path: string;
  label: string;
  page: number;
  perPage: number;
  total: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Pagination
      label={label}
      page={page}
      perPage={perPage}
      total={total}
      busy={pending}
      onPageChange={(next) =>
        startTransition(() =>
          router.push(
            next === 1
              ? path
              : path + (path.includes('?') ? '&' : '?') + 'page=' + next,
            {
              scroll: false,
            },
          ),
        )
      }
    />
  );
}
