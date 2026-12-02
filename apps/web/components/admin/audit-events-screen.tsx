'use client';
import { AdminPanel } from '@/components/admin/admin-panel';
import { EmptyRecords } from '@/components/admin/empty-records';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

import { useCallback, useState } from 'react';
import { adminApi, type AdminAuditEventList } from './admin-api';
import { AdminTimestamp } from './format';
import { PageHeader } from './page-header';
import { Pagination } from './pagination';
import {
  AdminErrorState,
  AdminForbiddenState,
  AdminLoadingState,
} from './admin-states';
import { useAdminData } from './use-admin-data';

const PAGE_SIZE = 50;

export function AuditEventsScreen() {
  const [page, setPage] = useState(1);
  const load = useCallback(
    (signal: AbortSignal) =>
      adminApi.listAuditEvents({ page, perPage: PAGE_SIZE, signal }),
    [page],
  );
  const { data, loading, error, terminalStatus, reload } =
    useAdminData<AdminAuditEventList>(load, '/audit-events');

  return (
    <>
      <PageHeader
        title="Audit events"
        description="Inspect the newest server-recorded administration events and their JSON metadata. This view is read-only."
      />

      {terminalStatus === 'forbidden' ? (
        <AdminForbiddenState permission="audit.read" />
      ) : null}
      {terminalStatus === 'redirecting' ? (
        <AdminLoadingState
          title="Your session has expired"
          description="Taking you to sign in before returning to Audit events."
          redirecting
        />
      ) : null}
      {terminalStatus === null && loading ? (
        <AdminLoadingState title="Loading audit events" />
      ) : null}
      {terminalStatus === null && !loading && (error || !data) ? (
        <AdminErrorState
          title="Audit events unavailable"
          message={error ?? 'The audit event list could not be loaded.'}
          onRetry={reload}
        />
      ) : null}

      {terminalStatus === null && !loading && data ? (
        <AdminPanel  aria-labelledby="audit-list-heading">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
            <div>
              <h2 className="text-lg font-semibold tracking-tight" id="audit-list-heading">Recorded activity</h2>
              <p>
                Newest events first, with stable server ordering and explicit
                empty values.
              </p>
            </div>
          </div>

          {data.events.length === 0 ? (
            <EmptyRecords  role="status">
              <h3 className="text-sm font-semibold">No audit events found</h3>
              <p>There are no recorded events on this page.</p>
              {page > 1 ? (
                <Button variant="outline"
                  
                  type="button"
                  onClick={() => setPage(1)}
                >
                  Return to first page
                </Button>
              ) : null}
            </EmptyRecords>
          ) : (
            <>
              <div className="min-w-0 overflow-hidden rounded-lg border">
                <Table className="bg-card [&_thead]:bg-muted/50 [&_td]:max-w-80 min-w-full [&_td]:max-w-72">
                  <TableCaption className="sr-only">
                    Audit events, page {data.page}
                  </TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Occurred</TableHead>
                      <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Actor</TableHead>
                      <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Action</TableHead>
                      <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Target</TableHead>
                      <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Request ID</TableHead>
                      <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">JSON details</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.events.map((event) => (
                      <TableRow key={event.id}>
                        <TableCell className="px-3 whitespace-normal wrap-anywhere">
                          <AdminTimestamp value={event.occurredAt} />
                        </TableCell>
                        <TableCell className="px-3 whitespace-normal wrap-anywhere">
                          {event.actorId ? (
                            <code>{event.actorId}</code>
                          ) : (
                            <span className="text-sm text-muted-foreground">
                              No actor recorded
                            </span>
                          )}
                        </TableCell>
                        <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="row">
                          <code>{event.action}</code>
                          <span className="text-sm text-muted-foreground">
                            Event {event.id}
                          </span>
                        </TableHead>
                        <TableCell className="px-3 whitespace-normal wrap-anywhere">
                          <span>{event.targetType}</span>
                          {event.targetId ? (
                            <code className="max-w-full overflow-x-auto rounded-md bg-muted p-3 text-xs">
                              {event.targetId}
                            </code>
                          ) : (
                            <span className="text-sm text-muted-foreground">
                              No target ID
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="px-3 whitespace-normal wrap-anywhere">
                          {event.requestId ? (
                            <code>{event.requestId}</code>
                          ) : (
                            <span className="text-sm text-muted-foreground">
                              Not recorded
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="px-3 whitespace-normal wrap-anywhere">
                          <details className="grid min-w-0 gap-2 [&_pre]:max-w-full [&_pre]:overflow-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-2 [&_pre]:text-xs [&_summary]:cursor-pointer">
                            <summary>Inspect JSON</summary>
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
                </Table>
              </div>
              <Pagination
                label="Audit event pages"
                page={data.page}
                perPage={data.perPage}
                total={data.total}
                busy={loading}
                onPageChange={setPage}
              />
            </>
          )}
        </AdminPanel>
      ) : null}
    </>
  );
}
