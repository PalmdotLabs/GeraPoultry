import { dayLabel } from './format';
import { DatePresets } from './date-presets';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { FormField, FormFieldLabel } from './form-layout';
import { reportDateSchema } from '@poultry/validation';
import { WorkspaceOverlay } from './workspace-overlay';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FarmListRetry } from '@/components/admin/farm-list-controls';
import { SetupRequired, WorkspaceAction } from './workspace-actions';
import { AdminPanel } from '@/components/admin/admin-panel';
import { redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import {
  FeedSaleForm,
  FeedShedMovementForm,
} from '@/components/admin/feed-distribution-forms';
import { PageHeader } from '@/components/admin/page-header';
import { currentFarmDate } from '@/lib/server/report-date';
import { feedSourceRecordId } from '@/lib/feed-stock-report';
import { getCookieSession } from '@/lib/server/session-context';

const reference = (id: string | null) => id?.slice(0, 8);

export async function FeedDistributionWorkspace({
  view,
  searchParams,
}: {
  view: 'movements' | 'sales';
  searchParams: Promise<{
    entry?: string;
    direction?: string;
    formula?: string;
    shed?: string;
    record?: string | string[];
    from?: string;
    to?: string;
    recipe?: string;
    party?: string;
  }>;
}) {
  const [access, query] = await Promise.all([getCookieSession(), searchParams]);
  const salesView = view === 'sales';
  const href = salesView ? '/feed-sales' : '/feed-distribution';
  const title = salesView ? 'Feed sales' : 'Feed distribution';
  const action = salesView ? 'Record feed sale' : 'Transfer or return feed';
  if (access.status === 'unauthenticated')
    redirect(`/login?next=${encodeURIComponent(href)}`);
  const permissions =
    access.status === 'authenticated' ? access.session.permissions : [];
  const can = (code: string) => permissions.includes(code);
  const canRead = can(salesView ? 'feed.sales.read' : 'feed.distribution.read');
  const canCreate = can(
    salesView ? 'feed.sales.create' : 'feed.distribution.create',
  );
  const entry = canCreate && (!canRead || query.entry === 'new');
  const entryPage = entry && (salesView || !canRead);
  const header = (
    <PageHeader
      title={entryPage ? action : title}
      description={
        salesView
          ? 'Review external sales of finished feed.'
          : 'Review mill stock and feed sent to or returned from sheds.'
      }
      actions={
        <>
          {entryPage && canRead && (
            <WorkspaceAction href={href}>
              Back to {title.toLowerCase()}
            </WorkspaceAction>
          )}
          {!entryPage && canCreate && (
            <WorkspaceAction
              primary
              href={`${href}?entry=new`}
              scroll={salesView}
              id={salesView ? undefined : 'new-feed-movement'}
            >
              {action}
            </WorkspaceAction>
          )}
          {salesView &&
            !entry &&
            (can('receivables.read') || can('payments.create')) && (
              <WorkspaceAction href="/receivables?type=feed">
                Feed receivables
              </WorkspaceAction>
            )}
        </>
      }
    />
  );
  if (access.status === 'forbidden')
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );
  const { supabase, session } = access;
  const canMove = entry && !salesView;
  const readMovements = canRead && !salesView;
  const canSell = entry && salesView;
  const readSales = canRead && !entry && salesView;
  const isAdmin = session.roles.some(({ code }) => code === 'admin');
  const canSeeStock = !salesView || canSell;
  if (!canRead && !canCreate)
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );

  const today = currentFarmDate();
  const record = feedSourceRecordId(query.record);
  const movementQuery = readMovements
    ? supabase
        .from('feed_shed_history')
        .select('*')
        .order('moved_on', { ascending: false })
        .order('id')
        .limit(50)
    : null;
  const salesQuery = readSales
    ? supabase
        .from('feed_sale_history')
        .select('*')
        .order('sold_on', { ascending: false })
        .order('id')
        .limit(50)
    : null;
  const from = reportDateSchema.safeParse(query.from).data;
  const to = reportDateSchema.safeParse(query.to).data;
  const recipe =
    typeof query.recipe === 'string' ? query.recipe.trim().slice(0, 120) : '';
  const party =
    typeof query.party === 'string' ? query.party.trim().slice(0, 120) : '';
  const invalid = !!(
    (query.from && !from) ||
    (query.to && !to) ||
    (from && to && from > to)
  );
  const filters = (
    <form method="get" className="flex gap-3 flex-wrap items-end">
      <FormField>
        <DatePicker label="From" name="from" defaultValue={from} />
      </FormField>
      <FormField>
        <DatePicker label="Through" name="to" defaultValue={to} />
      </FormField>
      <FormFieldLabel>
        Formula name
        <Input name="recipe" defaultValue={recipe} maxLength={120} />
      </FormFieldLabel>
      <FormFieldLabel>
        {salesView ? 'Customer name' : 'Shed name'}
        <Input name="party" defaultValue={party} maxLength={120} />
      </FormFieldLabel>
      <Button type="submit">Filter history</Button>
      <DatePresets />
      <WorkspaceAction href={href}>Clear</WorkspaceAction>
      <p className="basis-full text-sm text-muted-foreground">
        Latest 50 matches. Stock and net issued totals cover all dates.
      </p>
    </form>
  );
  if (!record && invalid)
    return (
      <>
        {header}
        {filters}
        <p role="alert">Check the date range.</p>
      </>
    );
  if (!record) {
    if (from) {
      movementQuery?.gte('moved_on', from);
      salesQuery?.gte('sold_on', from);
    }
    if (to) {
      movementQuery?.lte('moved_on', to);
      salesQuery?.lte('sold_on', to);
    }
    const contains = (v: string) =>
      '%' +
      v.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_') +
      '%';
    if (recipe) {
      movementQuery?.ilike('formula_name', contains(recipe));
      salesQuery?.ilike('formula_name', contains(recipe));
    }
    if (party) {
      movementQuery?.ilike('shed_name', contains(party));
      salesQuery?.ilike('customer_name', contains(party));
    }
  }
  if (record) {
    movementQuery?.eq('id', record);
    salesQuery?.eq('id', record);
  }
  const [stock, formulas, sheds, movements, summary, customers, sales] =
    await Promise.all([
      canSeeStock
        ? supabase.from('finished_feed_stock').select('*').order('name')
        : null,
      canMove || canSell
        ? supabase.from('feed_formulas').select('id,name').order('name')
        : null,
      canMove ? supabase.from('sheds').select('id,name').order('name') : null,
      movementQuery,
      readMovements && !record
        ? supabase
            .from('feed_shed_summary')
            .select('*')
            .order('shed_name')
            .order('formula_name')
        : null,
      canSell
        ? supabase.from('customers').select('id,name').order('name')
        : null,
      salesQuery,
    ]);
  if (
    [stock, formulas, sheds, movements, summary, customers, sales].some(
      (result) => result?.error,
    )
  )
    return (
      <>
        {header}
        <FarmListRetry
          title="Could not load feed distribution records"
          message="Try loading these records again."
        />
      </>
    );

  const stockByFormula = new Map(
    stock?.data?.map(({ id, quantity_kg }) => [id, quantity_kg]),
  );
  const saleFormulas =
    formulas?.data?.map(({ id, name }) => ({
      id,
      available: stockByFormula.get(id) ?? '0',
      name: `${name} · ${stockByFormula.get(id) ?? '0'} kg at mill`,
    })) ?? [];
  const direction =
    query.direction === 'return'
      ? 'return'
      : query.direction === 'transfer'
        ? 'transfer'
        : undefined;
  const selectedFormula = formulas?.data?.find(
    ({ id }) => id === query.formula,
  )?.id;
  const selectedShed = sheds?.data?.find(({ id }) => id === query.shed)?.id;
  const movementForm = canMove && (
    <FeedShedMovementForm
      formulas={formulas?.data ?? []}
      sheds={sheds?.data ?? []}
      today={today}
      selectedDirection={direction}
      selectedFormula={selectedFormula}
      selectedShed={selectedShed}
      millBalances={stock?.data ?? undefined}
      shedTotals={summary?.data ?? undefined}
    />
  );
  const movementTrigger =
    direction === 'return' && selectedShed && selectedFormula
      ? `feed-return-${selectedShed}-${selectedFormula}`
      : direction === 'transfer' && selectedFormula
        ? `feed-transfer-${selectedFormula}`
        : 'new-feed-movement';
  return (
    <>
      {header}
      <div
        className={
          canMove && entryPage && stock?.data
            ? 'grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.65fr)]'
            : 'grid min-w-0 gap-4'
        }
      >
        {!salesView && stock?.data && (
          <AdminPanel id="mill-stock" aria-labelledby="mill-stock-label">
            <h2
              className="text-lg font-semibold tracking-tight"
              id="mill-stock-label"
            >
              Available at the mill
            </h2>
            {stock.data.length ? (
              <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
                {stock.data.map((row) => (
                  <li
                    key={row.id}
                    className="flex flex-wrap items-baseline justify-between gap-3"
                  >
                    <span className="font-medium">{row.name}</span>
                    <strong className="tabular-nums">
                      {row.quantity_kg} kg
                    </strong>
                    {canRead &&
                      canCreate &&
                      row.id &&
                      Number(row.quantity_kg) > 0 && (
                        <WorkspaceAction
                          id={`feed-transfer-${row.id}`}
                          scroll={false}
                          href={`${href}?entry=new&direction=transfer&formula=${row.id}`}
                        >
                          Transfer feed
                        </WorkspaceAction>
                      )}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyRecords>No finished feed has been produced.</EmptyRecords>
            )}
          </AdminPanel>
        )}
        {canMove && entryPage && (
          <AdminPanel id="feed-transfer" aria-labelledby="feed-transfer-label">
            <h2
              className="text-lg font-semibold tracking-tight"
              id="feed-transfer-label"
            >
              Transfer or return feed
            </h2>
            {movementForm}
          </AdminPanel>
        )}
        {readMovements && canCreate && (
          <WorkspaceOverlay
            title={action}
            panel
            active={entry}
            closeHref={href}
            focusId={movementTrigger}
            fallbackFocusId="new-feed-movement"
          >
            {movementForm}
          </WorkspaceOverlay>
        )}
        {movements?.data && (
          <AdminPanel
            className="xl:col-span-full"
            id="feed-movements"
            aria-labelledby="feed-movements-label"
          >
            <h2
              className="text-lg font-semibold tracking-tight"
              id="feed-movements-label"
            >
              Shed feed movements
            </h2>
            {record ? (
              <WorkspaceAction href={href}>All feed movements</WorkspaceAction>
            ) : (
              <p>
                Transferred feed is treated as consumed unless unused feed is
                returned.
              </p>
            )}
            {summary?.data?.length ? (
              <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
                {summary.data.map((row) => (
                  <li key={`${row.shed_id}-${row.formula_id}`}>
                    {row.shed_name} · {row.formula_name} · {row.transferred_kg}{' '}
                    kg transferred · {row.returned_kg} kg returned ·{' '}
                    {row.net_transferred_kg} kg net issued · assumed consumed
                    unless returned
                    {canCreate &&
                      row.shed_id &&
                      row.formula_id &&
                      Number(row.net_transferred_kg) > 0 && (
                        <div className="mt-1">
                          <WorkspaceAction
                            id={`feed-return-${row.shed_id}-${row.formula_id}`}
                            scroll={false}
                            href={`${href}?entry=new&direction=return&formula=${row.formula_id}&shed=${row.shed_id}`}
                          >
                            Return unused feed
                          </WorkspaceAction>
                        </div>
                      )}
                  </li>
                ))}
              </ul>
            ) : !record ? (
              <EmptyRecords>No shed feed movements recorded.</EmptyRecords>
            ) : null}
            {!record && filters}
            {!record && !movements.data.length && (
              <EmptyRecords>No matching movements.</EmptyRecords>
            )}
            {record && !movements.data.length && (
              <EmptyRecords>
                This feed movement could not be found.
              </EmptyRecords>
            )}
            {!!movements.data.length && (
              <>
                <h3 className="text-sm font-semibold">
                  {record ? 'Feed movement record' : 'Recent movements'}
                </h3>
                <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
                  {movements.data.map((row) => (
                    <li key={row.id}>
                      #{reference(row.id)} · {dayLabel(row.moved_on)} ·{' '}
                      {row.shed_name} · {row.formula_name} · {row.quantity_kg}{' '}
                      kg ·{' '}
                      {row.direction === 'return'
                        ? 'Returned to mill'
                        : 'Transferred to shed'}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </AdminPanel>
        )}
        {canSell && (
          <AdminPanel id="new-feed-sale" aria-labelledby="new-feed-sale-label">
            <h2
              className="text-lg font-semibold tracking-tight"
              id="new-feed-sale-label"
            >
              Record an external feed sale
            </h2>
            {!customers?.data?.length && !isAdmin ? (
              <SetupRequired
                canManage={isAdmin}
                links={[
                  { href: '/settings/customers', label: 'Manage customers' },
                ]}
              >
                Add a customer before recording a sale.
              </SetupRequired>
            ) : (
              <FeedSaleForm
                formulas={saleFormulas}
                customers={customers?.data ?? []}
                canManage={isAdmin}
                today={today}
              />
            )}
          </AdminPanel>
        )}
        {sales?.data && (
          <AdminPanel id="feed-sales" aria-labelledby="feed-sales-label">
            <h2
              className="text-lg font-semibold tracking-tight"
              id="feed-sales-label"
            >
              {record ? 'Feed sale record' : 'Recent feed sales'}
            </h2>
            {record && (
              <WorkspaceAction href={href}>All feed sales</WorkspaceAction>
            )}
            {!record && filters}
            {sales.data.length ? (
              <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
                {sales.data.map((row) => (
                  <li key={row.id}>
                    #{reference(row.id)} · {row.customer_name} ·{' '}
                    {dayLabel(row.sold_on)} · {row.formula_name} ·{' '}
                    {row.quantity_kg} kg at ₹{row.unit_price}/kg · ₹
                    {row.total_amount} · {row.payment_terms} · Due{' '}
                    {dayLabel(row.due_on)}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyRecords>
                {record
                  ? 'This feed sale could not be found.'
                  : 'No matching feed sales.'}
              </EmptyRecords>
            )}
          </AdminPanel>
        )}
      </div>
    </>
  );
}
