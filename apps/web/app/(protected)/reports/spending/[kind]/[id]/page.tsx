import { FarmListRetry } from '@/components/admin/farm-list-controls';
import { Button } from '@/components/ui/button';
import { AdminPanel } from '@/components/admin/admin-panel';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import {
  spendingRecordTypeSchema,
  spendingReportEntrySchema,
} from '@poultry/validation';
import { PageHeader } from '@/components/admin/page-header';
import { getCookieSession } from '@/lib/server/session-context';
import {
  resolveSpendingFilters,
  spendingCategoryName,
  spendingQuery,
  spendingSources,
  type SpendingSearch,
} from '@/lib/server/spending-report';

export const metadata: Metadata = {
  title: 'Spending source record',
};
const report = '/reports/spending';

export default async function SpendingRecordPage({
  params,
  searchParams,
}: {
  params: Promise<{ kind: string; id: string }>;
  searchParams: Promise<SpendingSearch>;
}) {
  const { kind, id } = await params;
  const type = spendingRecordTypeSchema.safeParse(kind);
  if (
    !type.success ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  )
    notFound();

  const { filters } = resolveSpendingFilters(await searchParams);
  const back = filters ? `${report}?${spendingQuery(filters)}` : report;
  const access = await getCookieSession();
  if (access.status === 'unauthenticated') {
    const next = `${report}/${type.data}/${id}${filters ? `?${spendingQuery(filters)}` : ''}`;
    redirect(`/login?next=${encodeURIComponent(next)}`);
  }
  const permission =
    type.data === 'expense' ? 'expenses.read' : 'purchases.read';
  if (
    access.status !== 'authenticated' ||
    !access.session.permissions.includes(permission)
  )
    notFound();

  const { data, error } = await access.supabase
    .from('spending_report_entries')
    .select('*')
    .eq('record_type', type.data)
    .eq('record_id', id)
    .maybeSingle();
  const actions = (
    <Button asChild variant="outline">
      <Link href={back}>Back to spending report</Link>
    </Button>
  );
  if (error)
    return (
      <>
        <PageHeader
          title="Spending source record"
          description="Review the original purchase or expense entry."
          actions={actions}
        />
        <FarmListRetry
          title="Could not load the record"
          message="Try loading these records again."
        />
      </>
    );
  if (!data) notFound();
  const record = spendingReportEntrySchema.parse(data);

  return (
    <>
      <PageHeader
        title={record.description}
        description="Spending source record"
        actions={actions}
      />
      <AdminPanel>
        <h2 className="text-lg font-semibold tracking-tight">
          Recorded details
        </h2>
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 [&>div]:rounded-md [&>div]:bg-muted/45 [&>div]:p-3 [&_dt]:text-sm [&_dt]:text-muted-foreground [&_dd]:wrap-anywhere [&_dd]:font-medium">
          <div>
            <dt>Category</dt>
            <dd>
              {spendingCategoryName(record.category_key, record.category_name)}
            </dd>
          </div>
          <div>
            <dt>Date</dt>
            <dd>{record.entry_date}</dd>
          </div>
          <div>
            <dt>Amount</dt>
            <dd>₹{record.amount}</dd>
          </div>
          {record.supplier && (
            <div>
              <dt>Supplier or source</dt>
              <dd>{record.supplier}</dd>
            </div>
          )}
          {record.quantity && (
            <div>
              <dt>Quantity</dt>
              <dd>{record.quantity}</dd>
            </div>
          )}
          {record.payment_method && (
            <div>
              <dt>Payment method</dt>
              <dd>{record.payment_method}</dd>
            </div>
          )}
          {record.remarks && (
            <div>
              <dt>Remarks</dt>
              <dd>{record.remarks}</dd>
            </div>
          )}
          <div>
            <dt>Record ID</dt>
            <dd>{record.record_id}</dd>
          </div>
        </dl>
        <Link
          className="font-medium text-primary underline underline-offset-4 hover:text-foreground"
          href={spendingSources[record.record_type]}
        >
          Open workflow
        </Link>
      </AdminPanel>
    </>
  );
}
