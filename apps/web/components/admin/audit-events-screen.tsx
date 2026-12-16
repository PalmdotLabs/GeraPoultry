import { AdminTable } from '@/components/admin/admin-table';
import Link from 'next/link';
import { AdminPanel } from '@/components/admin/admin-panel';
import { EmptyRecords } from '@/components/admin/empty-records';
import { Button } from '@/components/ui/button';
import {
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

import type { AdminAuditEventList } from './admin-api';
import { AdminTimestamp } from './format';
import { PageHeader } from './page-header';
import { FarmListPagination, FarmListRetry } from './farm-list-controls';
import type { AdminRead } from '@/lib/server/admin-read';
import { AdminForbiddenState } from './admin-states';

export function AuditEventsScreen({
  result,
  names,
  page,
}: {
  names: Record<string, string>;
  result: AdminRead<AdminAuditEventList>;
  page: number;
}) {
  const { data, error, forbidden } = result;

  return (
    <>
      <PageHeader
        title="Audit events"
        description="Review who changed each record and when."
      />

      {forbidden ? (
        <AdminForbiddenState permission="audit.read" />
      ) : !data ? (
        <FarmListRetry title="Could not load audit history" message={error} />
      ) : (
        <AdminPanel aria-labelledby="audit-list-heading">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
            <div>
              <h2
                className="text-lg font-semibold tracking-tight"
                id="audit-list-heading"
              >
                Recorded activity
              </h2>
              <p>
                Newest activity first. All times are in India Standard Time.
              </p>
            </div>
          </div>

          {data.events.length === 0 ? (
            <EmptyRecords role="status">
              <h3 className="text-sm font-semibold">No audit events found</h3>
              <p>There are no recorded events on this page.</p>
              {page > 1 ? (
                <Button asChild variant="outline">
                  <Link href="/audit-events">Return to first page</Link>
                </Button>
              ) : null}
            </EmptyRecords>
          ) : (
            <>
              <div className="min-w-0 overflow-hidden rounded-lg border">
                <AdminTable className="[&_td]:max-w-80">
                  <TableCaption className="sr-only">
                    Audit events, page {data.page}
                  </TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">Occurred</TableHead>
                      <TableHead scope="col">Actor</TableHead>
                      <TableHead scope="col">Action</TableHead>
                      <TableHead scope="col">Target</TableHead>
                      <TableHead scope="col">Request ID</TableHead>
                      <TableHead scope="col">Changes</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.events.map((event) => (
                      <TableRow key={event.id}>
                        <TableCell>
                          <AdminTimestamp value={event.occurredAt} />
                        </TableCell>
                        <TableCell>
                          {event.actorId ? (
                            <span title={event.actorId}>
                              {names[event.actorId] ||
                                'User #' + event.actorId.slice(0, 8)}
                            </span>
                          ) : (
                            <span className="text-sm text-muted-foreground">
                              No actor recorded
                            </span>
                          )}
                        </TableCell>
                        <TableHead scope="row">
                          <strong className="block capitalize">
                            {event.action.replace(/[._]/g, ' ')}
                          </strong>
                          <span className="text-sm text-muted-foreground">
                            Event {event.id}
                          </span>
                        </TableHead>
                        <TableCell>
                          <span className="capitalize">
                            {event.targetType.replaceAll('_', ' ')}
                          </span>
                          {event.targetId ? (
                            <p title={event.targetId}>
                              #{event.targetId.slice(0, 8)}
                            </p>
                          ) : (
                            <span className="text-sm text-muted-foreground">
                              No target ID
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          {event.requestId ? (
                            <details>
                              <summary>Reference</summary>
                              <code>{event.requestId}</code>
                            </details>
                          ) : (
                            <span className="text-sm text-muted-foreground">
                              Not recorded
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          <dl className="text-sm">
                            {Object.entries(event.metadata)
                              .filter(
                                ([k, v]) =>
                                  !k.endsWith('Id') &&
                                  v !== null &&
                                  typeof v !== 'object',
                              )
                              .map(([k, v]) => (
                                <div key={k}>
                                  <dt className="font-medium capitalize">
                                    {k
                                      .replace(/([A-Z])/g, ' $1')
                                      .replaceAll('_', ' ')}
                                  </dt>
                                  <dd className="wrap-anywhere">{String(v)}</dd>
                                </div>
                              ))}
                          </dl>
                          <details className="grid min-w-0 gap-2 [&_pre]:max-w-full [&_pre]:overflow-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-2 [&_pre]:text-xs [&_summary]:cursor-pointer">
                            <summary>Technical details</summary>
                            <pre>
                              <code>
                                {JSON.stringify(event.metadata, null, 2)}
                              </code>
                            </pre>
                          </details>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </AdminTable>
              </div>
              <FarmListPagination
                path="/audit-events"
                label="Audit event pages"
                page={data.page}
                perPage={data.perPage}
                total={data.total}
              />
            </>
          )}
        </AdminPanel>
      )}
    </>
  );
}
