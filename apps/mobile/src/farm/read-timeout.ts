// Bound each employee GET independently. Keep the screen's signal separate so
// a timeout renders a retry state while leaving a screen stays silent.
export function withReadTimeout(
  request: typeof fetch,
  timeoutMs = 20_000,
): typeof fetch {
  return async (url, options) => {
    if (options?.method !== 'GET') return request(url, options);
    const screen = options.signal;
    const controller = new AbortController();
    const stop = () => controller.abort();
    if (screen?.aborted) stop();
    else screen?.addEventListener('abort', stop);
    const timer = setTimeout(stop, timeoutMs);
    try {
      return await request(url, { ...options, signal: controller.signal });
    } finally {
      clearTimeout(timer);
      screen?.removeEventListener('abort', stop);
    }
  };
}

// Observe real API requests. A closed screen cancels a read intentionally.
export function observeConnectivity(
  request: typeof fetch,
  notify: (available: boolean) => void,
): typeof fetch {
  return async (url, options) => {
    try {
      const response = await request(url, options);
      if (!options?.signal?.aborted) notify(response.status < 500);
      return response;
    } catch (error) {
      if (!options?.signal?.aborted) notify(false);
      throw error;
    }
  };
}
