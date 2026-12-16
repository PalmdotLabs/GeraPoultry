import Link from 'next/link';
import { calculate } from '@/lib/operations';
import type { PostingReview } from '@poultry/validation';
import type { AuthenticatedSession } from '@/lib/server/session-context';
import {
  postingKindSchema,
  postingKinds,
  postingListSchema,
  postingReviewSchema,
} from '@poultry/validation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { AdminPanel } from '@/components/admin/admin-panel';
import { PageHeader } from '@/components/admin/page-header';
import { WorkspaceAction } from '@/components/admin/workspace-actions';
import { FormFieldLabel } from '@/components/admin/form-layout';
import {
  period,
  PeriodFilters,
  PeriodTable,
  type PeriodInput,
  selectStyle,
  uuid,
} from '@/components/admin/period-report';
import { getAdminAccess } from '@/components/admin/server-access';
import { ChangeEditor } from '@/components/admin/record-changes';

const path = '/corrections';
export default async function Corrections({
  searchParams,
}: {
  searchParams: Promise<PeriodInput>;
}) {
  const access = await getAdminAccess('admin.access', path);
  if (
    access.status !== 'allowed' ||
    !access.session.roles.some((r) => r.code === 'admin')
  )
    return <AdminForbiddenState />;
  const input = await searchParams;
  const range = period(input);
  const kind = postingKindSchema.safeParse(input.kind).data;
  const history = input.view === 'history';
  if (kind && !input.all) range.params.set('kind', kind);
  if (history) range.params.set('view', 'history');
  const list = path + '?' + range.params;
  const back = list + (range.page > 1 ? '&page=' + range.page : '');
  if (input.id) {
    const id = uuid(input.id);
    const response =
      kind && id
        ? await access.supabase.rpc('review_posting', {
            p_kind: kind,
            p_id: id,
          })
        : null;
    const parsed = postingReviewSchema.safeParse(response?.data);
    const review = parsed.success ? parsed.data : null;
    return (
      <>
        <PageHeader
          title="Review linked entries"
          description="All entries below will be removed from active totals together. The originals will remain in reversal history. No money is sent or refunded."
          actions={
            <WorkspaceAction href={back}>Back to entries</WorkspaceAction>
          }
        />
        {review ? (
          <>
            <AdminPanel>
              <h2 className="font-semibold">
                Records to reverse · {review.entries.length}
              </h2>
              <ol className="divide-y">
                {review.entries.map((row, i) => (
                  <li
                    className="grid gap-1 py-3 text-sm wrap-anywhere"
                    key={row.id}
                  >
                    <strong>
                      {i === 0 ? 'Selected' : 'Linked'} ·{' '}
                      {postingKinds[row.kind]} · {row.booked}
                    </strong>
                    {row.label}
                    {!!row.layingCounts && (
                      <span>{row.layingCounts} laying-count records</span>
                    )}
                    <span className="text-xs text-muted-foreground">
                      #{row.id.slice(0, 8)}
                    </span>
                  </li>
                ))}
              </ol>
              <p className="text-sm">
                Reversing sales restores stock and cancels tray issues.
                Reversing receipts removes stock. Payment reversals reopen
                unpaid amounts on retained sales. Review any physical returns
                separately.
              </p>
            </AdminPanel>
            <AdminPanel>
              {review.entries[0].kind === 'customer_sales' && (
                <SaleImpact db={access.supabase} review={review} />
              )}
              <ChangeEditor key={review.token} review={review} back={back} />
            </AdminPanel>
          </>
        ) : (
          <AdminPanel role="alert">
            This entry has changed or could not be loaded. Return to entries to
            check its status.
          </AdminPanel>
        )}
      </>
    );
  }
  const response = range.valid
    ? await access.supabase.rpc('list_postings', {
        ...range.args,
        p_kind: kind ?? '',
        p_history: history,
      })
    : null;
  const parsed = postingListSchema.safeParse(response?.data);
  const report = parsed.success ? parsed.data : null;
  return (
    <>
      <PageHeader
        title="Corrections and reversals"
        description="Find an entry by its original transaction date. Review related records before making a change. Each change requires an administrator and a reason."
        actions={<WorkspaceAction href="/reports">Reports</WorkspaceAction>}
      />
      <PeriodFilters path={path} range={range} failed={!report}>
        <FormFieldLabel>
          Record type
          <select name="kind" defaultValue={kind ?? ''} className={selectStyle}>
            <option value="">All records</option>
            {Object.entries(postingKinds).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </FormFieldLabel>
        <FormFieldLabel>
          View
          <select
            name="view"
            className={selectStyle}
            defaultValue={history ? 'history' : 'active'}
          >
            <option value="active">Posted entries</option>
            <option value="history">Reversal history</option>
          </select>
        </FormFieldLabel>
      </PeriodFilters>
      {report && (
        <PeriodTable
          page={range.page}
          count={report.count}
          path={list}
          headers={[
            'Date',
            'Record',
            'Details',
            history ? 'Reversed by' : 'Action',
          ]}
        >
          {report.entries.map((row) => (
            <tr key={row.id}>
              <td>{row.booked}</td>
              <td>
                {postingKinds[row.kind]}
                <p className="text-xs text-muted-foreground">
                  #{row.id.slice(0, 8)}
                </p>
              </td>
              <td>
                {row.label}
                {row.replacement && (
                  <p className="text-xs">
                    Replacement · #{row.replacement.slice(0, 8)}
                  </p>
                )}
              </td>
              <td>
                {history ? (
                  <>
                    <strong>{row.actor}</strong>
                    <p>{row.reason}</p>
                    <p className="text-xs">
                      {row.reversed_at &&
                        new Date(row.reversed_at).toLocaleString('en-IN', {
                          timeZone: 'Asia/Kolkata',
                        })}
                    </p>
                  </>
                ) : (
                  <Link
                    className="text-primary underline"
                    href={
                      back +
                      '&id=' +
                      row.id +
                      (kind ? '' : '&all=1&kind=' + row.kind)
                    }
                  >
                    Review
                  </Link>
                )}
              </td>
            </tr>
          ))}
        </PeriodTable>
      )}
    </>
  );
}

async function SaleImpact({
  db,
  review,
}: {
  db: AuthenticatedSession['supabase'];
  review: PostingReview;
}) {
  const id = review.entries[0].id;
  const { egg_count, plastic_tray_count, paper_tray_count, quantity_kg } =
    review.fields;
  const [sale, payments, egg, feed] = await Promise.all([
    db
      .from('customer_sales')
      .select('customer_id,total_amount::text')
      .eq('id', id)
      .single(),
    db
      .from('customer_payment_history')
      .select('amount', { count: 'exact' })
      .eq('sale_id', id),
    egg_count
      ? db.from('egg_sales').select('grade_id').eq('sale_id', id).single()
      : null,
    quantity_kg
      ? db.from('feed_sales').select('formula_id').eq('sale_id', id).single()
      : null,
  ]);
  if (
    !sale.data ||
    !payments.data ||
    payments.count !== payments.data.length ||
    payments.data.some((p) => !p.amount) ||
    payments.count !==
      review.entries.filter((r) => r.kind === 'customer_payments').length
  )
    return (
      <p role="alert">
        Could not reconcile this sale with its receipts. Reload and review the
        linked records.
      </p>
    );
  const paid = payments.data.reduce(
    (n, p) => calculate(n, p.amount!, 'add')!,
    '0',
  );
  const total = sale.data.total_amount;
  const [eggs, mill, trays] = await Promise.all([
    egg?.data
      ? db
          .rpc('get_egg_saleable_stock')
          .eq('grade_id', egg.data.grade_id)
          .maybeSingle()
      : null,
    feed?.data
      ? db
          .from('finished_feed_stock')
          .select('quantity_kg')
          .eq('id', feed.data.formula_id)
          .maybeSingle()
      : null,
    Number(plastic_tray_count) > 0
      ? db
          .rpc('get_plastic_tray_balances')
          .eq('customer_id', sale.data.customer_id)
          .maybeSingle()
      : null,
  ]);
  const balance = eggs?.data?.available_eggs ?? mill?.data?.quantity_kg;
  const returned = egg_count ?? quantity_kg;
  const plastic = trays?.data?.outstanding;
  return (
    <div className="mb-5 grid gap-2 rounded-lg border p-4 text-sm wrap-anywhere">
      <strong>Sale #{id.slice(0, 8)} · Before any replacement</strong>
      <p>
        Sale ₹{total} → ₹0 · Receipts ₹{paid} → ₹0 · Still due ₹
        {calculate(total, paid, 'subtract')} → ₹0
      </p>
      <p>
        {egg_count ? 'Sellable eggs' : 'Mill stock (kg)'} ·{' '}
        {balance != null
          ? balance + ' → ' + calculate(balance, returned, 'add')
          : '+' + returned}
      </p>
      {egg_count && (
        <p>
          Cancel dispatch · {plastic_tray_count} plastic and {paper_tray_count}{' '}
          paper trays.
        </p>
      )}
      {plastic &&
        !review.entries.some((r) => r.kind === 'plastic_tray_activity') && (
          <p>
            Customer plastic balance · {plastic} →{' '}
            {calculate(plastic, plastic_tray_count, 'subtract')}
          </p>
        )}
      {review.entries.some((r) => r.kind === 'plastic_tray_activity') && (
        <p>
          All plastic issues and linked returns for this customer will be
          reversed. The remaining balance will be zero.
        </p>
      )}
      <p className="text-muted-foreground">
        Balances reflect this review. Saving checks the linked entries and
        available stock again.
      </p>
    </div>
  );
}
