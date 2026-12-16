import Link from 'next/link';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import type {
  BirdRow,
  DoseGroups,
  EggRow,
  FeedRow,
  Shed,
  ShedActivity as Data,
  ShedQuery,
  ShedRange,
} from '@/lib/server/shed-operations';
import {
  shedActions,
  shedOperationHref,
  type ShedAction,
} from '@/lib/shed-actions';
import { feedUnits, flockAge, formatFeed } from '@/lib/shed-metrics';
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
  sections,
  type Section,
  sharedDates,
  ShedLink,
  sum,
  Table,
  Totals,
} from './shed-operations-ui';

type Activity = {
  key: string;
  date: string;
  label: string;
  detail: string;
  href?: string;
  section: Section;
};

function BirdTable({
  rows,
  batchLink,
  health,
  today,
}: {
  rows: BirdRow[];
  batchLink: (id: string) => ReactNode;
  health: DoseGroups | 'error' | null;
  today: string;
}) {
  return rows.length ? (
    <Table
      label="Flock counts"
      columns={[
        'Batch',
        'Breed',
        'Age now',
        'Stage',
        'Initially placed',
        'Live birds',
      ]}
      rows={rows.map((row) => [
        batchLink(row.flock_id),
        row.flocks?.breeds?.name ?? '—',
        row.flocks ? flockAge(row.flocks, today) : '—',
        health instanceof Map ? (health.get(row.flock_id)?.stage ?? '—') : '—',
        count(row.bird_count),
        count(row.live_bird_count),
      ])}
    />
  ) : (
    <DataState>No birds currently housed.</DataState>
  );
}

function Timeline({
  rows,
  go,
}: {
  rows: Activity[];
  go: (section: Section) => string;
}) {
  return rows.length ? (
    <ul className="divide-y">
      {rows.map((row) => (
        <li
          key={row.key}
          className="grid gap-x-4 gap-y-1 py-3 first:pt-0 last:pb-0 sm:grid-cols-[7rem_1fr]"
        >
          <time dateTime={row.date} className="text-xs text-muted-foreground">
            {row.date}
          </time>
          <div className="min-w-0 text-sm">
            <ShedLink href={row.href ?? go(row.section)}>{row.label}</ShedLink>
            <p className="wrap-anywhere text-muted-foreground">{row.detail}</p>
          </div>
        </li>
      ))}
    </ul>
  ) : (
    <DataState>No activity in this period.</DataState>
  );
}

function DailyProduction({
  feed,
  eggs,
  go,
}: {
  feed: FeedRow[] | null;
  eggs: EggRow[] | null;
  go: (section: Section) => string;
}) {
  const feedByDay = group(feed ?? [], (row) => row.moved_on);
  const eggsByDay = group(eggs ?? [], (row) => row.collection_date);
  const days = [...new Set([...feedByDay.keys(), ...eggsByDay.keys()])]
    .sort((left, right) => right.localeCompare(left))
    .slice(0, 7);
  if (!days.length) return null;
  return (
    <Panel title="Recent feed and egg activity">
      <Table
        label="Daily feed and egg totals"
        columns={[
          'Date',
          ...(feed ? ['Feed delivered', 'Feed returned'] : []),
          ...(eggs ? ['Eggs collected'] : []),
        ]}
        rows={days.map((day) => {
          const { sent, returned } = feedTotals(feedByDay.get(day) ?? []);
          return [
            day,
            ...(feed ? [formatFeed(sent), formatFeed(returned)] : []),
            ...(eggs
              ? [
                  count(
                    sum(
                      eggsByDay.get(day) ?? [],
                      (row) => row.total_egg_count ?? 0,
                    ),
                  ),
                ]
              : []),
          ];
        })}
      />
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {feed && <ShedLink href={go('Feed')}>Feed history</ShedLink>}
        {eggs && <ShedLink href={go('Eggs')}>Egg collection history</ShedLink>}
      </div>
    </Panel>
  );
}

export function ShedDetails({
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
}: {
  shed: Shed;
  sheds: Shed[];
  path: string;
  active: Section;
  today: string;
  range: ShedRange | null;
  data: Data;
  health: DoseGroups | 'error' | null;
  query: ShedQuery;
  actions: ShedAction[];
}) {
  const tabs = sections.filter(
    (section) =>
      section === 'Overview' ||
      section === 'Activity' ||
      ((section === 'Birds' || section === 'Vaccinations') &&
        data.birds !== null) ||
      (section === 'Feed' && data.feed !== null) ||
      (section === 'Eggs' && data.eggs !== null) ||
      (!range && section === active),
  );
  const batches = Array.isArray(data.birds) ? data.birds : [];
  const current = batches.filter((row) => row.live_bird_count > 0);
  const batchNames = new Map(
    batches.map((row) => [row.flock_id, row.flocks?.batch_code]),
  );
  const shedNames = new Map(sheds.map((row) => [row.id, row.name]));
  const due = health instanceof Map ? scheduledDoses(batches, health) : [];
  const dueNow = due.filter((dose) => dose.due_date <= today);
  const batchName = (id: string | null) =>
    id ? (batchNames.get(id) ?? 'Batch') : 'Shed only';
  const batchLink = (id: string | null) =>
    id && batchNames.has(id) ? (
      <ShedLink href={flockPath(id)}>{batchName(id)}</ShedLink>
    ) : (
      batchName(id)
    );
  const go = (section: Section) => sectionHref(path, range, section);
  const actionLink = (id: ShedAction) =>
    actions.includes(id) && (
      <Button asChild size="sm" variant="outline">
        <Link href={shedOperationHref({ operation: id, shed: shed.id }, range)}>
          {shedActions.find((action) => action.id === id)?.title}
        </Link>
      </Button>
    );

  const records: Activity[] = [];
  const add = (record: Activity) => {
    records.push(record);
  };
  const feed = Array.isArray(data.feed) ? data.feed : [];
  const eggs = Array.isArray(data.eggs) ? data.eggs : [];
  const losses = Array.isArray(data.losses) ? data.losses : [];
  const movements = Array.isArray(data.movements) ? data.movements : [];
  const vaccinations = Array.isArray(data.vaccinations)
    ? data.vaccinations
    : [];
  const formulaName = (row: FeedRow) =>
    row.feed_formulas?.name ?? 'Formula unavailable';
  const feedDirection = (row: FeedRow) =>
    row.direction === 'return' ? 'Returned to mill' : 'Delivered to shed';
  const gradeName = (row: EggRow) =>
    row.egg_grades?.name ?? 'Grade unavailable';
  for (const row of batches) {
    const date = row.flocks?.arrival_date;
    if (
      row.bird_count > 0 &&
      date &&
      range &&
      date >= range.from &&
      date <= range.to
    )
      add({
        key: row.flock_id,
        date,
        label: 'Flock placement',
        detail: `${batchName(row.flock_id)} · ${count(row.bird_count)} birds`,
        href: flockPath(row.flock_id),
        section: 'Birds',
      });
  }
  for (const row of feed)
    add({
      key: row.id,
      date: row.moved_on,
      label: feedDirection(row),
      detail: `${formulaName(row)} · ${formatFeed(feedUnits(String(row.quantity_kg)))}`,
      section: 'Feed',
    });
  for (const row of eggs)
    add({
      key: row.id,
      date: row.collection_date,
      label: 'Egg collection',
      detail: `${gradeName(row)} · ${count(row.total_egg_count ?? 0)} eggs · ${row.shift}`,
      href: `/egg-collections?${new URLSearchParams({ date: row.collection_date, shed: shed.id, grade: row.grade_id, ...range })}`,
      section: 'Eggs',
    });
  for (const [index, row] of losses.entries())
    add({
      key: `loss-${index}`,
      date: row.recorded_date,
      label: 'Mortality',
      detail: `${batchName(row.flock_id)} · ${count(row.bird_count)} birds`,
      href: flockPath(row.flock_id),
      section: 'Birds',
    });
  const moveDetail = (row: (typeof movements)[number]) =>
    row.destination_shed_id === shed.id
      ? `From ${shedNames.get(row.source_shed_id) ?? 'another shed'}`
      : `To ${shedNames.get(row.destination_shed_id) ?? 'another shed'}`;
  for (const row of movements)
    add({
      key: row.id,
      date: row.movement_date,
      label:
        row.destination_shed_id === shed.id
          ? 'Birds moved in'
          : 'Birds moved out',
      detail: `${moveDetail(row)} · ${batchName(row.flock_id)} · ${count(row.bird_count)} birds`,
      href: `/flocks/${row.flock_id}/movements`,
      section: 'Birds',
    });
  for (const row of vaccinations)
    add({
      key: row.id,
      date: row.vaccination_date,
      label: 'Vaccination recorded',
      detail: `${row.vaccines?.name ?? 'Vaccine'} · ${batchName(row.flock_id)}`,
      href: row.flock_id ? `/flocks/${row.flock_id}/health` : undefined,
      section: 'Vaccinations',
    });
  records.sort(
    (left, right) =>
      right.date.localeCompare(left.date) || left.key.localeCompare(right.key),
  );

  const page = Number(query.page);
  const pageNumber =
    typeof query.page === 'string' && Number.isSafeInteger(page) && page > 0
      ? page
      : 1;
  const todayLabel = (date: string) =>
    date < today ? 'Overdue' : date === today ? 'Due today' : 'Upcoming';
  const recordSize = 35;
  const activityType =
    typeof query.activity === 'string'
      ? sections.find((section) => section.toLowerCase() === query.activity)
      : undefined;
  const activityRows = activityType
    ? records.filter((record) => record.section === activityType)
    : records;
  const historyCount =
    active === 'Activity'
      ? activityRows.length
      : active === 'Feed'
        ? feed.length
        : active === 'Eggs'
          ? eggs.length
          : active === 'Vaccinations'
            ? vaccinations.length
            : 0;
  const lastPage = Math.max(1, Math.ceil(historyCount / recordSize));
  const shownPage = Math.min(pageNumber, lastPage);
  const pageRows = <T,>(rows: T[]) =>
    rows.slice((shownPage - 1) * recordSize, shownPage * recordSize);
  const activityHref = (page: number, category?: Section) => {
    const href = sectionHref(path, range, active, page);
    return category ? `${href}&activity=${category.toLowerCase()}` : href;
  };

  return (
    <>
      {active === 'Overview' && actions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {actions.map((id) => (
            <span key={id}>{actionLink(id)}</span>
          ))}
        </div>
      )}
      <nav
        aria-label="Shed sections"
        className="flex flex-wrap gap-1 border-b pb-2"
      >
        {tabs.map((section) => (
          <Button
            asChild
            key={section}
            variant={section === active ? 'secondary' : 'ghost'}
            size="sm"
          >
            <Link
              href={go(section)}
              aria-current={section === active ? 'page' : undefined}
            >
              {section}
            </Link>
          </Button>
        ))}
      </nav>
      {active === 'Overview' && (
        <>
          <Totals {...data} />
          {Object.values(data).includes('error') && failed('error')}
          {data.birds && (
            <Panel
              title="Flocks in this shed"
              action={<ShedLink href={go('Birds')}>Bird history</ShedLink>}
            >
              {data.birds === 'error' ? (
                <DataState>Flock counts are unavailable.</DataState>
              ) : (
                <BirdTable rows={current} {...{ batchLink, health, today }} />
              )}
            </Panel>
          )}
          {data.birds && (
            <Panel
              title="Vaccinations"
              action={
                <ShedLink href={go('Vaccinations')}>
                  Vaccination records
                </ShedLink>
              }
            >
              {failed(health) ||
                (health instanceof Map &&
                  (due.length ? (
                    <div className="grid gap-1 text-sm">
                      <p className="font-medium">
                        {count(dueNow.length)} flock doses due or overdue
                      </p>
                      <p className="text-muted-foreground">
                        {due[0].batch} · {due[0].vaccine_name} ·{' '}
                        {due[0].dose_label} · {due[0].due_date}
                      </p>
                    </div>
                  ) : (
                    <DataState>
                      No outstanding scheduled doses for current flocks.
                    </DataState>
                  )))}
            </Panel>
          )}
          <DailyProduction
            feed={Array.isArray(data.feed) ? feed : null}
            eggs={Array.isArray(data.eggs) ? eggs : null}
            go={go}
          />
          <Panel
            title="Recent activity"
            action={<ShedLink href={go('Activity')}>View activity</ShedLink>}
          >
            {range ? (
              <Timeline rows={records.slice(0, 6)} go={go} />
            ) : (
              <DataState>Choose a date range to load activity.</DataState>
            )}
          </Panel>
        </>
      )}
      {active === 'Birds' &&
        (data.birds ? (
          <>
            <Panel
              title="Current and past flocks"
              action={
                <div className="flex flex-wrap gap-2">
                  {actionLink('arrival')}
                  {actionLink('stage')}
                </div>
              }
            >
              {failed(data.birds) || (
                <BirdTable rows={batches} {...{ batchLink, health, today }} />
              )}
            </Panel>
            <Panel title="Bird movements" action={actionLink('transfer')}>
              {failed(data.movements) ||
                (movements.length ? (
                  <Table
                    label="Bird movements"
                    columns={['Date', 'Batch', 'Movement', 'Birds']}
                    rows={movements.map((row) => [
                      <ShedLink
                        key={row.id}
                        href={`/flocks/${row.flock_id}/movements`}
                      >
                        {row.movement_date}
                      </ShedLink>,
                      batchLink(row.flock_id),
                      <span
                        key={row.id}
                        className="inline-flex items-center gap-1"
                      >
                        {row.destination_shed_id === shed.id ? (
                          <ArrowDownLeft
                            className="size-4"
                            aria-hidden="true"
                          />
                        ) : (
                          <ArrowUpRight className="size-4" aria-hidden="true" />
                        )}
                        {moveDetail(row)}
                      </span>,
                      count(row.bird_count),
                    ])}
                  />
                ) : (
                  <DataState>
                    {range
                      ? 'No bird movements recorded in this period.'
                      : 'Choose a date range to load movements.'}
                  </DataState>
                ))}
            </Panel>
            <Panel title="Mortality" action={actionLink('mortality')}>
              {failed(data.losses) ||
                (losses.length ? (
                  <Table
                    label="Mortality records"
                    columns={['Date', 'Batch', 'Birds lost']}
                    rows={losses.map((row) => [
                      row.recorded_date,
                      batchLink(row.flock_id),
                      count(row.bird_count),
                    ])}
                  />
                ) : (
                  <DataState>
                    {range
                      ? 'No mortality recorded in this period.'
                      : 'Choose a date range to load mortality.'}
                  </DataState>
                ))}
            </Panel>
          </>
        ) : (
          <DataState>Flock read access is required.</DataState>
        ))}
      {active === 'Feed' && (
        <Panel
          title="Feed delivered and returned"
          action={
            actionLink('feed') || (
              <ShedLink href="/feed-distribution">Feed distribution</ShedLink>
            )
          }
        >
          {failed(data.feed) ||
            (data.feed ? (
              <>
                <p className="text-sm text-muted-foreground">
                  Net feed sent is delivered feed minus returns recorded in the
                  selected period.
                </p>
                <Table
                  label="Feed totals by formula"
                  columns={[
                    'Formula',
                    'Delivered',
                    'Returned',
                    'Net feed sent',
                  ]}
                  rows={[
                    ['All formulas', feedTotals(feed)] as const,
                    ...Array.from(
                      group(feed, formulaName),
                      ([name, rows]) => [name, feedTotals(rows)] as const,
                    ),
                  ].map(([name, amounts]) => [
                    name,
                    formatFeed(amounts.sent),
                    formatFeed(amounts.returned),
                    formatFeed(amounts.net),
                  ])}
                />
                {feed.length ? (
                  <Table
                    label="Feed transfer and return history"
                    columns={['Date', 'Formula', 'Movement', 'Weight']}
                    rows={pageRows(feed).map((row) => [
                      row.moved_on,
                      formulaName(row),
                      feedDirection(row),
                      formatFeed(feedUnits(String(row.quantity_kg))),
                    ])}
                  />
                ) : (
                  <DataState>
                    No feed movements recorded in this period.
                  </DataState>
                )}
              </>
            ) : (
              <DataState>
                {range
                  ? 'Feed distribution read access is required.'
                  : 'Choose a date range to load feed movements.'}
              </DataState>
            ))}
        </Panel>
      )}
      {active === 'Eggs' && (
        <Panel
          title="Egg collections"
          action={
            actionLink('eggs') || (
              <ShedLink href={`/reports/egg-production?${sharedDates(range)}`}>
                Egg production report
              </ShedLink>
            )
          }
        >
          {failed(data.eggs) ||
            (data.eggs ? (
              <>
                <Table
                  label="Egg totals by grade"
                  columns={[
                    'Grade',
                    'Good',
                    'Cracked or broken',
                    'Dirty or stained',
                    'Total',
                  ]}
                  rows={[
                    ['All grades', eggs] as const,
                    ...group(eggs, gradeName),
                  ].map(([name, rows]) => [
                    name,
                    count(sum(rows, (row) => row.good_egg_count)),
                    count(sum(rows, (row) => row.cracked_egg_count)),
                    count(sum(rows, (row) => row.dirty_egg_count)),
                    count(sum(rows, (row) => row.total_egg_count ?? 0)),
                  ])}
                />
                {eggs.length ? (
                  <Table
                    label="Egg collection history"
                    columns={[
                      'Date',
                      'Shift',
                      'Batch',
                      'Grade',
                      'Good',
                      'Cracked',
                      'Dirty',
                      'Total',
                    ]}
                    rows={pageRows(eggs).map((row) => [
                      <ShedLink
                        key={row.id}
                        href={`/egg-collections?${new URLSearchParams({
                          date: row.collection_date,
                          shed: shed.id,
                          grade: row.grade_id,
                          ...range,
                        })}`}
                      >
                        {row.collection_date}
                      </ShedLink>,
                      row.shift,
                      batchLink(row.flock_id),
                      gradeName(row),
                      count(row.good_egg_count),
                      count(row.cracked_egg_count),
                      count(row.dirty_egg_count),
                      count(row.total_egg_count ?? 0),
                    ])}
                  />
                ) : (
                  <DataState>No eggs collected in this period.</DataState>
                )}
                {!!current.length && (
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    {current.map((row) => (
                      <ShedLink
                        key={row.flock_id}
                        href={`/flocks/${row.flock_id}/hen-day`}
                      >
                        Hen-day for {batchName(row.flock_id)}
                      </ShedLink>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <DataState>
                {range
                  ? 'Egg collection read access is required.'
                  : 'Choose a date range to load egg collections.'}
              </DataState>
            ))}
        </Panel>
      )}
      {active === 'Vaccinations' &&
        (data.birds ? (
          <>
            <Panel title="Scheduled doses for current flocks">
              <p className="text-sm text-muted-foreground">
                Schedules follow the flock. A shared flock’s dose can appear in
                more than one shed.
              </p>
              {failed(health) ||
                (due.length ? (
                  <Table
                    label="Current flock vaccination schedule"
                    columns={['Batch', 'Vaccine', 'Dose', 'Due date', 'Status']}
                    rows={due.map((dose) => [
                      <ShedLink
                        key={dose.flockId}
                        href={`/flocks/${dose.flockId}/health`}
                      >
                        {dose.batch}
                      </ShedLink>,
                      dose.vaccine_name,
                      dose.dose_label,
                      dose.due_date,
                      todayLabel(dose.due_date),
                    ])}
                  />
                ) : (
                  <DataState>
                    No outstanding scheduled doses for current flocks.
                  </DataState>
                ))}
            </Panel>
            <Panel
              title="Vaccinations recorded in this shed"
              action={
                actionLink('vaccination') || (
                  <ShedLink href="/flocks/shed-vaccinations">
                    Shed vaccination records
                  </ShedLink>
                )
              }
            >
              {failed(data.vaccinations) ||
                (vaccinations.length ? (
                  <Table
                    label="Shed vaccination history"
                    columns={['Date', 'Vaccine', 'Dose', 'Scope', 'Remarks']}
                    rows={pageRows(vaccinations).map((row) => [
                      row.vaccination_date,
                      row.vaccines?.name ?? 'Vaccine',
                      row.vaccine_schedules?.dose_label ?? '—',
                      row.flock_id ? (
                        <ShedLink
                          key={row.id}
                          href={`/flocks/${row.flock_id}/health`}
                        >
                          {batchName(row.flock_id)}
                        </ShedLink>
                      ) : (
                        'Shed only'
                      ),
                      <span
                        key={row.id}
                        className="block max-w-72 whitespace-normal wrap-anywhere"
                      >
                        {row.remarks ?? '—'}
                      </span>,
                    ])}
                  />
                ) : (
                  <DataState>
                    {range
                      ? 'No vaccinations recorded here in this period.'
                      : 'Choose a date range to load vaccinations.'}
                  </DataState>
                ))}
            </Panel>
          </>
        ) : (
          <DataState>Flock read access is required.</DataState>
        ))}
      {active === 'Activity' && (
        <Panel title="Shed activity">
          {Object.values(data).includes('error') && failed('error')}
          <nav aria-label="Filter activity" className="flex flex-wrap gap-2">
            {[
              undefined,
              ...tabs.filter(
                (section) => section !== 'Overview' && section !== 'Activity',
              ),
            ].map((section) => (
              <Button
                asChild
                key={section ?? 'all'}
                size="sm"
                variant={activityType === section ? 'secondary' : 'outline'}
              >
                <Link href={activityHref(1, section)}>
                  {section ?? 'All activity'}
                </Link>
              </Button>
            ))}
          </nav>
          {range ? (
            <Timeline rows={pageRows(activityRows)} go={go} />
          ) : (
            <DataState>Choose a date range to load activity.</DataState>
          )}
        </Panel>
      )}
      {lastPage > 1 && (
        <nav
          aria-label="Record pages"
          className="flex flex-wrap items-center justify-end gap-3 text-sm"
        >
          <span>
            Page {shownPage} of {lastPage}
          </span>
          {shownPage > 1 && (
            <Button asChild size="sm" variant="outline">
              <Link href={activityHref(shownPage - 1, activityType)}>
                Previous
              </Link>
            </Button>
          )}
          {shownPage < lastPage && (
            <Button asChild size="sm" variant="outline">
              <Link href={activityHref(shownPage + 1, activityType)}>Next</Link>
            </Button>
          )}
        </nav>
      )}
    </>
  );
}
