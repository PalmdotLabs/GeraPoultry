import Link from 'next/link';
import { ArrowLeftRight, House } from 'lucide-react';
import { notFound } from 'next/navigation';
import { AdminPanel } from '@/components/admin/admin-panel';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { FarmListRetry } from '@/components/admin/farm-list-controls';
import { getAdminAccess } from '@/components/admin/server-access';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  readSheds,
  readShedActivity,
  readShedData,
  readShedFlockHealth,
  shedDateRange,
  type ShedQuery,
  type ShedRange,
} from '@/lib/server/shed-operations';
import {
  sections,
  sectionHref,
  ShedLink,
  type Section,
} from './shed-operations-ui';
import { availableShedActions, shedOperationHref } from '@/lib/shed-actions';
import { ShedDetails } from './shed-details';
import { ShedDirectory } from './shed-directory';

function DateFilters({
  path,
  dates,
  today,
  section,
}: {
  path: string;
  dates: ShedRange;
  today: string;
  section: Section;
}) {
  const shortcuts = [1, 7, 30].map((days) => {
    const start = new Date(today + 'T00:00:00Z');
    start.setUTCDate(start.getUTCDate() - days + 1);
    return { from: start.toISOString().slice(0, 10), to: today };
  });
  return (
    <AdminPanel aria-label="Activity dates" className="gap-3 py-4 sm:py-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <form
          key={`${dates.from}:${dates.to}`}
          action={path}
          className="flex flex-wrap items-end gap-2"
        >
          {section !== 'Overview' && (
            <input type="hidden" name="section" value={section.toLowerCase()} />
          )}
          <label className="grid gap-1 text-xs font-medium">
            From
            <Input type="date" name="from" defaultValue={dates.from} required />
          </label>
          <label className="grid gap-1 text-xs font-medium">
            To
            <Input type="date" name="to" defaultValue={dates.to} required />
          </label>
          <Button variant="outline" type="submit">
            Apply dates
          </Button>
        </form>
        <div className="flex flex-wrap gap-1" aria-label="Date shortcuts">
          {shortcuts.map((range, index) => (
            <Button
              key={range.from}
              asChild
              size="sm"
              variant={
                range.from === dates.from && range.to === dates.to
                  ? 'secondary'
                  : 'ghost'
              }
            >
              <Link href={sectionHref(path, range, section)}>
                {['Today', 'Last 7 days', 'Last 30 days'][index]}
              </Link>
            </Button>
          ))}
        </div>
      </div>
    </AdminPanel>
  );
}

export async function ShedWorkspace({
  id,
  query,
}: {
  id?: string;
  query: ShedQuery;
}) {
  const path = id ? `/sheds/${id}` : '/sheds';
  const access = await getAdminAccess('farm.setup.read', path);
  if (access.status !== 'allowed')
    return <AdminForbiddenState permission="farm.setup.read" />;
  const active =
    sections.find((section) => section.toLowerCase() === query.section) ??
    'Overview';
  const { today, defaults, range } = shedDateRange(query);
  const sheds = await readShedData(readSheds(access.supabase));
  if (sheds === 'error')
    return (
      <FarmListRetry
        title="Sheds couldn’t be loaded"
        message="Reload the page to try again."
      />
    );
  const shed = id ? sheds.find((item) => item.id === id) : undefined;
  if (id && !shed) notFound();

  const data = await readShedActivity(
    access.supabase,
    access.session.permissions,
    range,
    id,
  );
  const includeHealth =
    active === 'Overview' || active === 'Birds' || active === 'Vaccinations';
  const health =
    includeHealth && Array.isArray(data.birds)
      ? await readShedData(
          readShedFlockHealth(
            access.supabase,
            [
              ...new Set(
                data.birds
                  .filter((row) => row.live_bird_count > 0)
                  .map((row) => row.flock_id),
              ),
            ],
            today,
            Boolean(id),
          ),
        )
      : null;
  const actions = availableShedActions(access.session.permissions).map(
    ({ id }) => id,
  );
  const canTransfer = actions.includes('transfer');
  const isAdmin = access.session.roles.some(({ code }) => code === 'admin');
  return (
    <div className="mx-auto grid w-full min-w-0 max-w-[1320px] gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b pb-4">
        <div className="min-w-0">
          {shed && (
            <nav aria-label="Breadcrumb" className="mb-2 text-sm">
              <ShedLink href={sectionHref('/sheds', range, 'Overview')}>
                Sheds
              </ShedLink>
              <span className="text-muted-foreground"> / {shed.name}</span>
            </nav>
          )}
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary">
              <House aria-hidden="true" className="size-5" />
            </span>
            <h1 className="wrap-anywhere text-3xl font-semibold tracking-tight sm:text-4xl">
              {shed?.name ?? 'Sheds'}
            </h1>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {!shed && isAdmin && (
            <Button asChild variant="outline">
              <Link href="/farm-setup/sheds">Shed setup</Link>
            </Button>
          )}
          {actions.length > 0 && (
            <Button asChild variant={canTransfer ? 'outline' : 'default'}>
              <Link href={shedOperationHref({ shed: shed?.id }, range)}>
                Shed operations
              </Link>
            </Button>
          )}
          {canTransfer && (
            <Button asChild>
              <Link
                href={shedOperationHref(
                  { operation: 'transfer', shed: shed?.id },
                  range,
                )}
              >
                <ArrowLeftRight aria-hidden="true" /> Transfer birds
              </Link>
            </Button>
          )}
        </div>
      </header>
      <DateFilters
        path={path}
        section={shed ? active : 'Overview'}
        today={today}
        dates={range ?? defaults}
      />
      {!range && (
        <p role="alert" className="text-sm font-medium text-destructive">
          Enter a valid date range with the start on or before the end.
        </p>
      )}
      {shed ? (
        <ShedDetails
          {...{
            shed,
            sheds,
            path,
            active,
            today,
            range,
            data,
            health,
            query,
            actions,
          }}
        />
      ) : (
        <ShedDirectory
          {...{ sheds, data, health, range, today, isAdmin }}
          canOperate={actions.length > 0}
        />
      )}
    </div>
  );
}
