'use client';

import { useCallback, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ApiClientError } from '@poultry/api-client';
import type { AdminRead } from '@/lib/server/admin-read';

type TerminalStatus = 'redirecting' | 'forbidden' | null;
type ErrorSource = 'load' | 'mutation';

export function useAdminApiErrors(returnTo: string) {
  const router = useRouter();
  const [terminalStatus, setTerminalStatus] = useState<TerminalStatus>(null);

  const handleError = useCallback(
    (
      caught: unknown,
      fallback: string,
      options: { source?: ErrorSource } = {},
    ) => {
      if (!(caught instanceof ApiClientError)) return fallback;

      if (caught.status === 401) {
        setTerminalStatus('redirecting');
        router.replace(`/login?next=${encodeURIComponent(returnTo)}`);
      } else if (
        caught.status === 403 &&
        (options.source ?? 'load') === 'load'
      ) {
        setTerminalStatus('forbidden');
      }

      return caught.message;
    },
    [returnTo, router],
  );

  return { handleError, terminalStatus };
}

interface AdminData<T> {
  data: T | null;
  setData: (update: (current: T | null) => T | null) => void;
  loading: boolean;
  error: string | null;
  terminalStatus: TerminalStatus;
  reload: () => void;
  handleError: (
    caught: unknown,
    fallback: string,
    options?: { source?: ErrorSource },
  ) => string;
}

export function useAdminData<T>(
  result: AdminRead<T>,
  returnTo: string,
): AdminData<T> {
  const router = useRouter();
  const [loading, startTransition] = useTransition();
  const [override, setOverride] = useState<{
    result: AdminRead<T>;
    data: T | null;
  } | null>(null);
  const { handleError, terminalStatus } = useAdminApiErrors(returnTo);
  const data = override?.result === result ? override.data : result.data;

  function setData(update: (current: T | null) => T | null) {
    setOverride((current) => ({
      result,
      data: update(current?.result === result ? current.data : result.data),
    }));
  }

  function reload() {
    startTransition(() => router.refresh());
  }

  return {
    data,
    setData,
    loading,
    error: result.error,
    terminalStatus: terminalStatus ?? (result.forbidden ? 'forbidden' : null),
    reload,
    handleError,
  };
}
