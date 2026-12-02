import 'server-only';

import { AdministrativeHttpError } from './admin-api';

export type AdminRead<T> =
  | { data: T; error: null; forbidden: false }
  | { data: null; error: string; forbidden: boolean };

export async function readAdminData<T>(
  read: () => Promise<T>,
  fallback: string,
): Promise<AdminRead<T>> {
  try {
    return { data: await read(), error: null, forbidden: false };
  } catch (error) {
    if (error instanceof AdministrativeHttpError) {
      return {
        data: null,
        error: error.message,
        forbidden: error.status === 403,
      };
    }
    return { data: null, error: fallback, forbidden: false };
  }
}
