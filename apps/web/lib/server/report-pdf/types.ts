import type { AuthenticatedSession } from '../session-context';

export type Client = AuthenticatedSession['supabase'];
export type Filters = Record<string, string | undefined>;
export type Value = string | number | bigint | null;
export type Section = {
  title: string;
  headers: string[];
  rows: Value[][];
  numeric?: number[];
};
export type Report = {
  subtitle?: string;
  metrics?: [string, Value][];
  note?: string;
  sections: Section[];
};

export class InvalidFilters extends Error {}

export function required<T>(data: T | null | undefined): T {
  if (data == null) throw new Error('Incomplete report');
  return data;
}

// Both PostgREST and the report RPCs limit page sizes. Stop only at the
// declared count and fail closed if pagination stops or the count changes.
export async function allPages<T>(
  load: (offset: number) => Promise<{ rows: T[]; total: number }>,
) {
  const rows: T[] = [];
  let total: number | undefined;
  do {
    const page = await load(rows.length);
    if (
      !Number.isSafeInteger(page.total) ||
      (total !== undefined && total !== page.total) ||
      rows.length + page.rows.length > page.total ||
      (!page.rows.length && rows.length < page.total)
    )
      throw new Error('Incomplete report');
    total = page.total;
    rows.push(...page.rows);
  } while (rows.length < total);
  return rows;
}

export function allRows<T>(
  load: (
    start: number,
    end: number,
  ) => PromiseLike<{ data: T[] | null; count: number | null; error: unknown }>,
) {
  return allPages(async (start) => {
    const { data, count, error } = await load(start, start + 499);
    if (error) throw new Error('Report query failed');
    return { rows: required(data), total: required(count) };
  });
}

export function reference(id: string) {
  return '#' + id.slice(0, 8);
}
