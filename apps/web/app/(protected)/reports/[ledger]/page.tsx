import { ReportDownload } from '@/components/admin/report-download';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { activityReportSchema } from '@poultry/validation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { PageHeader } from '@/components/admin/page-header';
import { WorkspaceAction } from '@/components/admin/workspace-actions';
import { FormFieldLabel } from '@/components/admin/form-layout';
import {
  period,
  PeriodFilters,
  PeriodTable,
  type PeriodInput,
  Metrics,
  selectStyle,
  uuid,
} from '@/components/admin/period-report';
import { getAdminAccess } from '@/components/admin/server-access';

export default async function Ledger({
  params,
  searchParams,
}: {
  params: Promise<{ ledger: string }>;
  searchParams: Promise<PeriodInput>;
}) {
  const { ledger } = await params;
  if (ledger !== 'sales' && ledger !== 'trays') notFound();
  const sales = ledger === 'sales';
  const path = '/reports/' + ledger;
  const access = await getAdminAccess(
    sales ? 'receivables.read' : 'trays.read',
    path,
  );
  if (access.status !== 'allowed') return <AdminForbiddenState />;
  const input = await searchParams;
  const range = period(input);
  const customer = uuid(input.customer);
  if (customer) range.params.set('customer', customer);
  if (input.customer && !customer) range.valid = false;
  const response = range.valid
    ? await access.supabase.rpc('ledger_report', {
        ...range.args,
        p_kind: ledger,
        p_customer: customer as string,
      })
    : null;
  const parsed = activityReportSchema.safeParse(response?.data);
  const report = parsed.success ? parsed.data : null;
  const admin = access.session.roles.some((r) => r.code === 'admin');
  return (
    <>
      <PageHeader
        title={sales ? 'Sales and payments' : 'Tray activity'}
        description={
          sales
            ? 'Sales use the sale date and payments use the receipt date. Outstanding and overdue amounts include all dates for the selected customer.'
            : 'Period activity includes issues, returns, adjustments and paper dispatches. The current plastic balance includes all dates.'
        }
        actions={
          <>
            {report && (
              <ReportDownload
                path={sales ? '/reports/sales' : '/reports/trays'}
                filters={{
                  from: range.from,
                  to: range.to,
                  customer: customer ?? undefined,
                }}
              />
            )}
            <WorkspaceAction href={sales ? '/receivables' : '/tray-ledger'}>
              Customer balances
            </WorkspaceAction>
            <WorkspaceAction href="/reports">Reports</WorkspaceAction>
          </>
        }
      />
      <PeriodFilters range={range} path={path} failed={!report}>
        <FormFieldLabel>
          Customer
          <select
            className={selectStyle}
            name="customer"
            defaultValue={customer ?? ''}
          >
            <option value="">All customers</option>
            {report?.choices.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </FormFieldLabel>
      </PeriodFilters>
      {report && (
        <>
          <Metrics
            items={report.summary.flatMap((label, i): [string, string][] =>
              i % 2 === 0
                ? [[label, (sales ? '₹' : '') + report.summary[i + 1]]]
                : [],
            )}
          />
          <PeriodTable
            page={range.page}
            count={report.count}
            path={path + '?' + range.params}
            headers={[
              'Date',
              'Customer',
              'Activity',
              ...(sales
                ? ['Amount', 'Due', 'Unpaid now']
                : ['Plastic change', 'Paper out']),
              'Reference',
            ]}
          >
            {report.entries.map((row) => {
              const kind =
                'amount' in row
                  ? row.due_on
                    ? 'customer_sales'
                    : 'customer_payments'
                  : row.kind === 'Dispatch'
                    ? 'customer_sales'
                    : 'plastic_tray_activity';
              return (
                <tr key={row.id}>
                  <td>{row.day}</td>
                  <td>{row.customer}</td>
                  <td>
                    {row.kind}
                    {'remarks' in row && row.remarks && (
                      <p className="text-muted-foreground wrap-anywhere">
                        {row.remarks}
                      </p>
                    )}
                  </td>
                  {'amount' in row ? (
                    <>
                      <td>
                        <span className="whitespace-nowrap">₹{row.amount}</span>
                      </td>
                      <td>
                        <span className="whitespace-nowrap">
                          {row.due_on ?? '—'}
                        </span>
                      </td>
                      <td>
                        <span className="whitespace-nowrap">
                          {row.outstanding === null
                            ? '—'
                            : '₹' + row.outstanding}
                        </span>
                      </td>
                    </>
                  ) : (
                    <>
                      <td>{row.plastic}</td>
                      <td>{row.paper}</td>
                    </>
                  )}
                  <td className="text-xs">
                    {admin ? (
                      <Link
                        className="underline"
                        href={
                          '/corrections?' +
                          new URLSearchParams({
                            kind,
                            id: row.id,
                            from: row.day,
                            to: row.day,
                          })
                        }
                      >
                        Review #{row.id.slice(0, 8)}
                      </Link>
                    ) : (
                      '#' + row.id.slice(0, 8)
                    )}
                    {'sale_id' in row && row.sale_id !== row.id && (
                      <p>Sale · #{row.sale_id.slice(0, 8)}</p>
                    )}
                  </td>
                </tr>
              );
            })}
          </PeriodTable>
        </>
      )}
    </>
  );
}
