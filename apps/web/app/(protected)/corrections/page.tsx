import Link from 'next/link';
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
                      {row.id}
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
                <p className="text-xs text-muted-foreground">{row.id}</p>
              </td>
              <td>
                {row.label}
                {row.replacement && (
                  <p className="text-xs">Replacement · {row.replacement}</p>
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
