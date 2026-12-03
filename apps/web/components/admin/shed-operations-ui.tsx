import Link from 'next/link';
import { Bird, Egg, Factory } from 'lucide-react';
import type { ReactNode } from 'react';
import { AdminPanel } from '@/components/admin/admin-panel';
import { FarmListRetry } from '@/components/admin/farm-list-controls';
import type {
  BirdRow,
  DoseGroups,
  EggRow,
  FeedRow,
  LossRow,
  ShedRange,
} from '@/lib/server/shed-operations';
import { feedUnits, formatFeed } from '@/lib/shed-metrics';

export const count = (value: number) => value.toLocaleString('en-IN');
const linkClass = 'font-medium text-primary underline-offset-4 hover:underline';
export const flockPath = (id: string) => `/flocks/${id}/mortality`;
export const sections = [
  'Overview',
  'Birds',
  'Feed',
  'Eggs',
  'Vaccinations',
  'Activity',
] as const;
export type Section = (typeof sections)[number];

export function sum<T>(rows: readonly T[], get: (row: T) => number) {
  return rows.reduce((total, row) => total + get(row), 0);
}

export function feedTotals(rows: FeedRow[]) {
  let sent = 0n;
  let returned = 0n;
  for (const row of rows) {
    const units = feedUnits(String(row.quantity_kg));
    if (row.direction === 'return') returned += units;
    else sent += units;
  }
  return { sent, returned, net: sent - returned };
}

export function group<T>(rows: T[], key: (row: T) => string) {
  const grouped = new Map<string, T[]>();
  for (const row of rows) {
    const id = key(row);
    const current = grouped.get(id) ?? [];
    current.push(row);
    grouped.set(id, current);
  }
  return grouped;
}

export function sharedDates(range: ShedRange | null) {
  return new URLSearchParams(range ? { from: range.from, to: range.to } : {});
}

export function sectionHref(
  path: string,
  range: ShedRange | null,
  section: Section,
  page = 1,
) {
  const params = sharedDates(range);
  if (section !== 'Overview') params.set('section', section.toLowerCase());
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return `${path}${query ? `?${query}` : ''}`;
}

function Metric({
  label,
  value,
  icon,
  caption,
}: {
  label: string;
  value: string;
  icon: ReactNode;
  caption?: string;
}) {
  return (
    <AdminPanel className="gap-2 p-4 sm:p-4">
      <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <span className="text-primary [&_svg]:size-4" aria-hidden="true">
          {icon}
        </span>
        {label}
      </div>
      <div className="wrap-anywhere text-2xl font-semibold tracking-tight tabular-nums">
        {value}
      </div>
      {caption && <p className="text-xs text-muted-foreground">{caption}</p>}
    </AdminPanel>
  );
}

export function Panel({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <AdminPanel>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        {action}
      </div>
      {children}
    </AdminPanel>
  );
}

export function DataState({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
      {children}
    </p>
  );
}

export function Table({
  columns,
  rows,
  label,
}: {
  columns: string[];
  rows: ReactNode[][];
  label: string;
}) {
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={label}
      className="overflow-auto rounded-lg border"
    >
      <table className="w-full whitespace-nowrap text-sm">
        <thead className="bg-muted/55 text-left text-xs text-muted-foreground">
          <tr>
            {columns.map((column) => (
              <th
                key={column}
                scope="col"
                className="px-3 py-2.5 font-semibold"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row, index) => (
            <tr key={index} className="hover:bg-muted/25">
              {row.map((cell, column) =>
                column === 0 ? (
                  <th
                    key={column}
                    scope="row"
                    className="px-3 py-3 text-left font-medium"
                  >
                    {cell}
                  </th>
                ) : (
                  <td key={column} className="px-3 py-3 tabular-nums">
                    {cell}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ShedLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={linkClass}>
      {children}
    </Link>
  );
}

export function scheduledDoses(birds: BirdRow[], health: DoseGroups) {
  return birds
    .filter((row) => row.live_bird_count > 0)
    .flatMap((row) =>
      (health.get(row.flock_id)?.doses ?? [])
        .filter((dose) => !dose.vaccination_date && dose.due_date)
        .map((dose) => ({
          ...dose,
          flockId: row.flock_id,
          batch: row.flocks?.batch_code ?? 'Batch',
        })),
    )
    .sort((left, right) => left.due_date.localeCompare(right.due_date));
}

export function failed(data: unknown) {
  return data === 'error' ? (
    <FarmListRetry
      title="Some records couldn’t be loaded"
      message="Reload the page to try again."
    />
  ) : null;
}

export function Totals({
  birds,
  feed,
  eggs,
  losses,
  current = false,
}: {
  birds?: BirdRow[] | 'error' | null;
  feed?: FeedRow[] | 'error' | null;
  eggs?: EggRow[] | 'error' | null;
  losses?: LossRow[] | 'error' | null;
  current?: boolean;
}) {
  const unavailable = 'Unavailable';
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {birds && (
        <Metric
          icon={<Bird />}
          label="Live birds"
          value={
            birds === 'error'
              ? unavailable
              : count(sum(birds, (row) => row.live_bird_count))
          }
          caption={
            current
              ? 'Current count across all sheds'
              : 'Current count in this shed'
          }
        />
      )}
      {feed && (
        <Metric
          icon={<Factory />}
          label="Net feed sent"
          value={
            feed === 'error' ? unavailable : formatFeed(feedTotals(feed).net)
          }
          caption="Delivered minus returns"
        />
      )}
      {eggs && (
        <Metric
          icon={<Egg />}
          label="Eggs collected"
          value={
            eggs === 'error'
              ? unavailable
              : count(sum(eggs, (row) => row.total_egg_count ?? 0))
          }
          caption="All grades and qualities"
        />
      )}
      {losses && (
        <Metric
          icon={<Bird />}
          label="Birds lost"
          value={
            losses === 'error'
              ? unavailable
              : count(sum(losses, (row) => row.bird_count))
          }
          caption="Recorded mortality"
        />
      )}
    </div>
  );
}
