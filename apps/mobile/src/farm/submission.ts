import { ApiClientError } from '@poultry/api-client';

// A timeout may have occurred after the transaction committed.
export function isDefiniteRejection(error: unknown): error is ApiClientError {
  return (
    error instanceof ApiClientError &&
    !(
      error.status === null ||
      error.status === 408 ||
      error.status >= 500 ||
      error.code === 'INVALID_RESPONSE'
    )
  );
}

export async function withSubmissionTimeout<T>(
  post: (signal: AbortSignal) => Promise<T>,
) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);
  try {
    return await post(controller.signal);
  } finally {
    clearTimeout(timeout);
  }
}
