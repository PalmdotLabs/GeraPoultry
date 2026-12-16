import { DatePresets } from '@/components/admin/date-presets';
import { type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { AdminPanel } from './admin-panel';
import { AdminTable } from './admin-table';
import { FormField } from './form-layout';
import { FarmListPagination, FarmListRetry } from './farm-list-controls';
import { FormFeedback } from './form-feedback';
import { WorkspaceAction } from './workspace-actions';
import { farmListPage, listPageSize } from '@/lib/server/farm-lists';
import {
  currentFarmDate,
  reportRangeParams,
  resolveReportRange,
} from '@/lib/server/report-date';

export type PeriodInput = Record<string, string | string[] | undefined>;
export function period(input: PeriodInput) {
  const today = currentFarmDate();
  const range = resolveReportRange(
    input.from === undefined && input.to === undefined
      ? { from: today.slice(0, 8) + '01', to: today }
      : input,
  );
  const requested = farmListPage(input.page);
  const page = (requested - 1) * listPageSize <= 2147483647 ? requested : 1;
  return {
    ...range,
    page,
    params: reportRangeParams(range.from, range.to),
    args: {
      p_from: range.from ?? '',
      p_to: range.to ?? '',
      p_offset: (page - 1) * listPageSize,
    },
  };
}
export const selectStyle =
  'h-9 max-w-full rounded-md border bg-background px-3 text-sm';
export function PeriodFilters({
  path,
  range,
  children,
  failed,
}: {
  path: string;
  range: ReturnType<typeof period>;
  children: ReactNode;
  failed: boolean;
}) {
  return (
    <AdminPanel>
      <form
        className="flex flex-wrap items-end gap-3"
        method="get"
        action={path}
      >
        <FormField>
          <DatePicker
            name="from"
            label="From"
            defaultValue={range.from}
            required
          />
        </FormField>
        <FormField>
          <DatePicker
            name="to"
            label="Through"
            defaultValue={range.to}
            required
          />
        </FormField>
        {children}
        <Button type="submit">Apply filters</Button>
        <WorkspaceAction href={path}>Reset</WorkspaceAction>
        <DatePresets />
      </form>
      {!range.valid ? (
        <FormFeedback tone="error">Choose valid dates in order.</FormFeedback>
      ) : failed ? (
        <FarmListRetry
          title="Could not load records"
          message="Check the filters and try again."
        />
      ) : null}
    </AdminPanel>
  );
}
export function PeriodTable({
  headers,
  children,
  count,
  page,
  path,
}: {
  headers: string[];
  children: ReactNode;
  count: number;
  page: number;
  path: string;
}) {
  return (
    <AdminPanel>
      {count === 0 ? (
        <p>No entries match these filters.</p>
      ) : (page - 1) * listPageSize >= count ? (
        <WorkspaceAction href={path}>Return to first page</WorkspaceAction>
      ) : (
        <>
          <AdminTable className="text-sm tabular-nums [&_td:first-child]:whitespace-nowrap [&_tr]:border-b [&_th]:py-3 [&_th]:text-left [&_td]:py-3">
            <thead>
              <tr>
                {headers.map((h) => (
                  <th key={h} scope="col">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>{children}</tbody>
          </AdminTable>
          <FarmListPagination
            path={path}
            label="Report pages"
            page={page}
            total={count}
            perPage={listPageSize}
          />
        </>
      )}
    </AdminPanel>
  );
}
export function Metrics({ items }: { items: [string, string][] }) {
  return (
    <dl className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-3">
      {items.map(([label, value]) => (
        <div key={label} className="rounded-xl border bg-card p-4">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="mt-2 text-xl font-semibold tabular-nums wrap-anywhere">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
export function uuid(value: unknown) {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
    ? value
    : null;
}
