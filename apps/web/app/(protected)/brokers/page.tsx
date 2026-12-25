import { redirect } from 'next/navigation';
import { financeUrl } from '@poultry/api-client';
import { brokerStatementSchema } from '@poultry/validation';
import { balanceLabel } from '@poultry/validation/quantities';
import { getCookieSession } from '@/lib/server/session-context';
import { currentFarmDate, resolveReportRange } from '@/lib/server/report-date';
import { allRows, reference } from '@/lib/server/report-pdf/types';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { PageHeader } from '@/components/admin/page-header';
import { BrokerName, BrokerPayment } from '@/components/admin/broker-forms';
import { AdminPanel } from '@/components/admin/admin-panel';
import { FormFieldLabel } from '@/components/admin/form-layout';
import { FormSelect } from '@/components/ui/form-select';
import { DatePicker } from '@/components/ui/date-picker';
import { Button } from '@/components/ui/button';
import { WorkspaceAction } from '@/components/admin/workspace-actions';

export const metadata = { title: 'Brokers' };
export default async function Brokers({
  searchParams,
}: {
  searchParams: Promise<{
    id?: string;
    from?: string;
    to?: string;
    offset?: string;
  }>;
}) {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated') redirect('/login?next=/brokers');
  if (access.status !== 'authenticated') return <AdminForbiddenState />;
  const { supabase: db, session } = access;
  const manage = session.permissions.includes('brokers.manage'),
    read = session.permissions.includes('brokers.read');
  if (!read && !manage) return <AdminForbiddenState />;
  const q = await searchParams;
  const brokers = await allRows((start, end) =>
    db
      .from('brokers')
      .select('id,name', { count: 'exact' })
      .order('name')
      .order('id')
      .range(start, end),
  );
  const broker = q.id ? brokers.find((b) => b.id === q.id) : brokers[0];
  const today = currentFarmDate();
  const { from, to, valid } = resolveReportRange({
    from: q.from ?? today.slice(0, 8) + '01',
    to: q.to ?? today,
  });
  const offset = /^\d{1,8}$/.test(q.offset ?? '') ? Number(q.offset) : 0;
  const result =
    read && broker && valid && from && to
      ? await db.rpc('broker_statement', {
          p_broker: broker.id,
          p_from: from,
          p_to: to,
          p_offset: offset,
        })
      : null;
  const s =
    result && !result.error ? brokerStatementSchema.parse(result.data) : null;
  const page = (start: number) =>
    '/brokers?' +
    new URLSearchParams({
      id: broker?.id ?? '',
      from: from ?? '',
      to: to ?? '',
      offset: String(start),
    });
  return (
    <>
      <PageHeader
        title="Brokers"
        description="Track purchase brokerage, payments and advances by broker."
      />
      <div className="grid gap-4">
        {manage && (
          <AdminPanel>
            <details open={!brokers.length}>
              <summary className="cursor-pointer font-semibold">
                Add broker
              </summary>
              <div className="mt-4 max-w-md">
                <BrokerName />
              </div>
            </details>
          </AdminPanel>
        )}
        {!brokers.length ? (
          <p>No brokers recorded.</p>
        ) : (
          <AdminPanel>
            <form className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <FormFieldLabel>
                Broker
                <FormSelect name="id" defaultValue={broker?.id} required>
                  {brokers.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </FormSelect>
              </FormFieldLabel>
              {read && (
                <>
                  <DatePicker
                    label="From"
                    required
                    name="from"
                    defaultValue={from}
                  />
                  <DatePicker label="To" required name="to" defaultValue={to} />
                </>
              )}
              <Button type="submit">
                {read ? 'View statement' : 'Select broker'}
              </Button>
            </form>
            {broker && manage && (
              <details>
                <summary className="cursor-pointer text-sm">
                  Rename {broker.name}
                </summary>
                <div className="mt-3 max-w-md">
                  <BrokerName key={broker.id + broker.name} broker={broker} />
                </div>
              </details>
            )}
            {(!broker || (read && !s)) && (
              <p role="alert">
                {!valid
                  ? 'Check the statement dates.'
                  : 'Could not load the selected broker. Select a broker and try again.'}
              </p>
            )}
          </AdminPanel>
        )}
        {broker && s && (
          <>
            <AdminPanel>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">{broker.name}</h2>
                <strong className="rounded-md bg-muted px-3 py-2">
                  Current balance · {balanceLabel(s.current)}
                </strong>
              </div>
              {session.permissions.includes('brokers.pay') && (
                <BrokerPayment
                  key={broker.id + s.current}
                  id={broker.id}
                  balance={s.current}
                  today={today}
                />
              )}
            </AdminPanel>
            <AdminPanel>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-semibold">
                  Statement · {from} to {to}
                </h2>
                <Button asChild variant="outline">
                  <a
                    href={financeUrl({
                      view: 'broker',
                      id: broker.id,
                      from,
                      to,
                      pdf: 'yes',
                    })}
                  >
                    Download PDF
                  </a>
                </Button>
              </div>
              <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[
                  ['Opening', balanceLabel(s.opening)],
                  ['Brokerage', '₹' + s.charged],
                  ['Paid', '₹' + s.paid],
                  ['Closing', balanceLabel(s.closing)],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-md bg-muted p-3">
                    <dt className="text-sm text-muted-foreground">{label}</dt>
                    <dd className="font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm [&_td]:p-2 [&_th]:p-2">
                  <thead>
                    <tr>
                      {[
                        'Date',
                        'Entry',
                        'Brokerage',
                        'Paid',
                        'Balance',
                        'Remarks',
                      ].map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {s.entries.map((r) => (
                      <tr key={r.id} className="border-t">
                        <td className="whitespace-nowrap">{r.day}</td>
                        <td>
                          {r.detail}{' '}
                          <span className="text-muted-foreground">
                            {reference(r.id)}
                          </span>
                        </td>
                        <td>{r.payment ? '—' : '₹' + r.amount}</td>
                        <td>{r.payment ? '₹' + r.amount : '—'}</td>
                        <td>{balanceLabel(r.balance)}</td>
                        <td className="max-w-xs wrap-anywhere">
                          {r.remarks || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!s.entries.length && <p>No activity in this period.</p>}
              <div className="flex items-center gap-2">
                {offset > 0 && (
                  <WorkspaceAction href={page(Math.max(0, offset - 50))}>
                    Newer
                  </WorkspaceAction>
                )}
                <span>{s.count} entries</span>
                {offset + 50 < s.count && (
                  <WorkspaceAction href={page(offset + 50)}>
                    Older
                  </WorkspaceAction>
                )}
              </div>
            </AdminPanel>
          </>
        )}
      </div>
    </>
  );
}
