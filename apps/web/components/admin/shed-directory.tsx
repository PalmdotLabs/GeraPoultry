import Link from 'next/link';
import { ArrowRight, Syringe } from 'lucide-react';
import { AdminPanel } from '@/components/admin/admin-panel';
import { Button } from '@/components/ui/button';
import type {
  DoseGroups,
  Shed,
  ShedActivity as Data,
  ShedRange,
} from '@/lib/server/shed-operations';
import { shedOperationHref } from '@/lib/shed-actions';
import { flockAge, formatFeed } from '@/lib/shed-metrics';
import {
  count,
  DataState,
  failed,
  feedTotals,
  flockPath,
  group,
  Panel,
  scheduledDoses,
  sectionHref,
  ShedLink,
  sum,
  Totals,
} from './shed-operations-ui';

export function ShedDirectory({
  sheds,
  data,
  health,
  range,
  today,
  isAdmin,
  canOperate,
}: {
  sheds: Shed[];
  data: Data;
  health: DoseGroups | 'error' | null;
  range: ShedRange | null;
  today: string;
  isAdmin: boolean;
  canOperate: boolean;
}) {
  const birds = group(
    Array.isArray(data.birds) ? data.birds : [],
    (row) => row.shed_id,
  );
  const feeds = group(
    Array.isArray(data.feed) ? data.feed : [],
    (row) => row.shed_id,
  );
  const eggs = group(
    Array.isArray(data.eggs) ? data.eggs : [],
    (row) => row.shed_id,
  );
  const losses = group(
    Array.isArray(data.losses) ? data.losses : [],
    (row) => row.shed_id,
  );
  const attention =
    health instanceof Map
      ? new Set(
          sheds.flatMap((shed) =>
            scheduledDoses(birds.get(shed.id) ?? [], health)
              .filter((dose) => dose.due_date <= today)
              .map((dose) => `${dose.flockId}:${dose.id}`),
          ),
        ).size
      : 0;
  return (
    <>
      <Totals {...data} current />
      {[data.birds, data.feed, data.eggs, data.losses, health].some(
        (value) => value === 'error',
      ) && failed('error')}
      {attention > 0 && (
        <p className="flex items-center gap-2 rounded-lg border bg-muted/35 p-3 text-sm">
          <Syringe aria-hidden="true" className="size-4 text-primary" />
          {count(attention)} flock vaccine{' '}
          {attention === 1 ? 'dose due or overdue' : 'doses due or overdue'}{' '}
          across the farm
        </p>
      )}
      {sheds.length === 0 ? (
        <Panel title="No sheds configured">
          <DataState>
            {isAdmin ? (
              <ShedLink href="/farm-setup/sheds?entry=new">
                Add the first shed
              </ShedLink>
            ) : (
              'An administrator can add sheds in Farm setup.'
            )}
          </DataState>
        </Panel>
      ) : (
        <div className="grid gap-3" aria-label="Shed comparison">
          {sheds.map((shed) => {
            const batches = birds.get(shed.id) ?? [];
            const due =
              health instanceof Map
                ? scheduledDoses(batches, health).filter(
                    (dose) => dose.due_date <= today,
                  ).length
                : null;
            return (
              <AdminPanel key={shed.id} className="gap-3 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold tracking-tight">
                      <ShedLink
                        href={sectionHref(
                          `/sheds/${shed.id}`,
                          range,
                          'Overview',
                        )}
                      >
                        {shed.name}
                      </ShedLink>
                    </h2>
                    {Array.isArray(data.birds) && (
                      <p className="text-sm text-muted-foreground">
                        {batches.length
                          ? `${count(sum(batches, (row) => row.live_bird_count))} live birds · ${batches.length} ${batches.length === 1 ? 'batch' : 'batches'}`
                          : 'No birds currently housed'}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {canOperate && (
                      <Button asChild size="sm" variant="outline">
                        <Link
                          href={shedOperationHref({ shed: shed.id }, range)}
                          aria-label={`Operations for ${shed.name}`}
                        >
                          Operations
                        </Link>
                      </Button>
                    )}
                    <Button asChild variant="ghost" size="sm">
                      <Link
                        href={sectionHref(
                          `/sheds/${shed.id}`,
                          range,
                          'Overview',
                        )}
                        aria-label={`Open shed ${shed.name}`}
                      >
                        View shed <ArrowRight aria-hidden="true" />
                      </Link>
                    </Button>
                  </div>
                </div>
                {batches.length > 0 && (
                  <ul className="flex flex-wrap gap-2 text-xs">
                    {batches.map((row) => (
                      <li
                        key={row.flock_id}
                        className="rounded-md bg-muted px-2 py-1 wrap-anywhere"
                      >
                        <ShedLink href={flockPath(row.flock_id)}>
                          {row.flocks?.batch_code ?? 'Batch'}
                        </ShedLink>
                        {' · '}
                        {row.flocks
                          ? flockAge(row.flocks, today)
                          : 'Age unavailable'}
                        {' · '}
                        {count(row.live_bird_count)} birds
                      </li>
                    ))}
                  </ul>
                )}
                <dl className="flex flex-wrap gap-x-6 gap-y-2 border-t pt-3 text-sm [&_dt]:text-xs [&_dt]:text-muted-foreground [&_dd]:font-medium">
                  {Array.isArray(data.feed) && (
                    <div>
                      <dt>Net feed sent</dt>
                      <dd>
                        {formatFeed(feedTotals(feeds.get(shed.id) ?? []).net)}
                      </dd>
                    </div>
                  )}
                  {Array.isArray(data.eggs) && (
                    <div>
                      <dt>Eggs collected</dt>
                      <dd>
                        {count(
                          sum(
                            eggs.get(shed.id) ?? [],
                            (row) => row.total_egg_count ?? 0,
                          ),
                        )}
                      </dd>
                    </div>
                  )}
                  {Array.isArray(data.losses) && (
                    <div>
                      <dt>Birds lost</dt>
                      <dd>
                        {count(
                          sum(
                            losses.get(shed.id) ?? [],
                            (row) => row.bird_count,
                          ),
                        )}
                      </dd>
                    </div>
                  )}
                  {due !== null && (
                    <div>
                      <dt>Flock doses due or overdue</dt>
                      <dd>
                        {due ? (
                          <ShedLink
                            href={sectionHref(
                              `/sheds/${shed.id}`,
                              range,
                              'Vaccinations',
                            )}
                          >
                            {count(due)}
                          </ShedLink>
                        ) : (
                          '0'
                        )}
                      </dd>
                    </div>
                  )}
                </dl>
              </AdminPanel>
            );
          })}
        </div>
      )}
    </>
  );
}
