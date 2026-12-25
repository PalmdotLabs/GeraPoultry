import { NextResponse } from 'next/server';
import {
  brokerWriteSchema,
  brokerStatementSchema,
  financeQuerySchema,
  financeDataSchema,
} from '@poultry/validation';
import { balanceLabel } from '@poultry/validation/quantities';
import {
  AdministrativeHttpError,
  adminResponseHeaders,
  handleApiError,
  mapRpcError,
  parseJsonBody,
  requireAdministrativeAccess,
} from '@/lib/server/admin-api';
import { getRequestSession } from '@/lib/server/session-context';
import {
  allPages,
  allRows,
  reference,
  type Report,
} from '@/lib/server/report-pdf/types';
import { currentFarmDate } from '@/lib/server/report-date';
import { receivables } from '@/lib/server/report-pdf/ledgers';
import { periodReport } from '@/lib/server/report-pdf/period';

function invalid(): never {
  throw new AdministrativeHttpError(
    400,
    'VALIDATION_ERROR',
    'Check the report and date range.',
  );
}
function respond(data: unknown) {
  return NextResponse.json(
    { data: financeDataSchema.parse(data) },
    { headers: adminResponseHeaders },
  );
}
async function pdf(name: string, report: Report, from: string, to: string) {
  const { renderPdf } = await import('@/lib/server/report-pdf/render');
  const bytes = await renderPdf(name, report, currentFarmDate(), { from, to });
  return new Response(new Uint8Array(bytes), {
    headers: {
      ...adminResponseHeaders,
      'Content-Type': 'application/pdf',
      'Content-Disposition':
        'attachment; filename="' +
        name.replaceAll(' ', '-') +
        '-' +
        from +
        '-' +
        to +
        '.pdf"',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
export async function GET(request: Request) {
  const requestId = crypto.randomUUID();
  try {
    const params = new URL(request.url).searchParams;
    const parsed = financeQuerySchema.safeParse(Object.fromEntries(params));
    if (!parsed.success || new Set(params.keys()).size !== params.size)
      return invalid();
    const q = parsed.data;
    const { view, offset, id, kind } = q;
    const access = await getRequestSession(request);
    if (access.status === 'unauthenticated')
      throw new AdministrativeHttpError(
        401,
        'UNAUTHENTICATED',
        'Sign in to continue.',
      );
    if (access.status !== 'authenticated')
      throw new AdministrativeHttpError(
        403,
        'FORBIDDEN',
        'Active profile required.',
      );
    const { supabase: db, session } = access;
    const can = (code: string) => session.permissions.includes(code);
    const allowed =
      view === 'directory'
        ? can('brokers.read') || can('brokers.manage')
        : view === 'broker'
          ? can('brokers.read')
          : view === 'sales' || view === 'receivables'
            ? can('receivables.read')
            : view === 'ingredient'
              ? can('purchases.read')
              : can('admin.access') &&
                session.roles.some((r) => r.code === 'admin');
    if (!allowed)
      throw new AdministrativeHttpError(
        403,
        'FORBIDDEN',
        'Access required for this ledger.',
      );
    if (view === 'directory') {
      const brokers = await allRows((start, end) =>
        db
          .from('brokers')
          .select('id,name', { count: 'exact' })
          .order('name')
          .order('id')
          .range(start, end),
      );
      return respond({ view, brokers });
    }
    if (view === 'review' && kind && id) {
      const { data, error } = await db.rpc('review_posting', {
        p_kind: kind,
        p_id: id,
      });
      if (error) throw mapRpcError(error);
      return respond({ view, review: data });
    }
    const { from, to } = q;
    if (!from || !to) return invalid();
    if (view === 'changes' && kind) {
      const { data, error } = await db.rpc('list_postings', {
        p_kind: kind,
        p_from: from,
        p_to: to,
        p_history: q.history === 'yes',
        p_offset: offset,
      });
      if (error) throw mapRpcError(error);
      return respond({ view, list: data });
    }
    if (view === 'receivables' && q.pdf) {
      return await pdf(
        'Receivables',
        await receivables(db, { from, to }, currentFarmDate()),
        from,
        to,
      );
    }
    if (view === 'sales') {
      if (q.pdf)
        return await pdf(
          'Sales and payments',
          await periodReport(db, 'sales', { from, to, customer: id }),
          from,
          to,
        );
      const { data, error } = await db.rpc('ledger_report', {
        p_kind: 'sales',
        p_customer: (id ?? null) as string,
        p_from: from,
        p_to: to,
        p_offset: offset,
      });
      if (error) throw mapRpcError(error);
      return respond({ view, sales: data });
    }
    if (view === 'ingredient' && q.pdf) {
      const { ingredients } = await import('@/lib/server/report-pdf/feed');
      return await pdf(
        'Ingredient purchases',
        await ingredients(db, { from, to }),
        from,
        to,
      );
    }
    if (view === 'ingredient') {
      const { data, count, error } = await db
        .from('ingredient_purchase_history')
        .select(
          'id,purchased_on,ingredient,supplier,quantity_kg,material_cost,broker,brokerage,purchase_cost',
          { count: 'exact' },
        )
        .gte('purchased_on', from)
        .lte('purchased_on', to)
        .order('purchased_on', { ascending: false })
        .order('id')
        .range(offset, offset + 49);
      if (error) throw mapRpcError(error);
      return respond({ view, entries: data, count });
    }
    if (view !== 'broker' || !id) return invalid();
    const load = async (start: number) => {
      const { data, error } = await db.rpc('broker_statement', {
        p_broker: id,
        p_from: from,
        p_to: to,
        p_offset: start,
      });
      if (error) throw mapRpcError(error);
      return brokerStatementSchema.parse(data);
    };
    const statement = await load(q.pdf ? 0 : offset);
    if (!q.pdf) return respond({ view, statement });
    const summary = (s: typeof statement) =>
      JSON.stringify({ ...s, entries: undefined });
    const entries = await allPages(async (start) => {
      const page = start ? await load(start) : statement;
      if (summary(page) !== summary(statement))
        throw new AdministrativeHttpError(
          409,
          'CONFLICT',
          'Ledger changed. Download again.',
        );
      return { rows: page.entries, total: page.count };
    });
    return await pdf(
      'Broker statement',
      {
        subtitle: statement.name,
        metrics: [
          ['Opening', balanceLabel(statement.opening)],
          ['Brokerage', '₹' + statement.charged],
          ['Paid', '₹' + statement.paid],
          ['Closing', balanceLabel(statement.closing)],
        ],
        sections: [
          {
            title: 'Broker activity',
            headers: [
              'Date',
              'Purchase / payment',
              'Reference',
              'Charge ₹',
              'Paid ₹',
              'Balance',
              'Remarks',
            ],
            numeric: [3, 4],
            rows: entries.map((r) => [
              r.day,
              r.detail,
              reference(r.id),
              r.payment ? null : r.amount,
              r.payment ? r.amount : null,
              balanceLabel(r.balance),
              r.remarks,
            ]),
          },
        ],
      },
      from,
      to,
    );
  } catch (e) {
    return handleApiError(e, requestId);
  }
}
export async function POST(request: Request) {
  const requestId = crypto.randomUUID();
  try {
    const input = await parseJsonBody(request, brokerWriteSchema);
    const { supabase: db, session } = await requireAdministrativeAccess(
      request,
      input.action === 'broker' ? 'brokers.manage' : 'brokers.pay',
      { requestId, mutation: true },
    );
    if (input.action === 'pay' && !session.permissions.includes('brokers.read'))
      throw new AdministrativeHttpError(
        403,
        'FORBIDDEN',
        'Broker ledger permission required.',
      );
    const { data, error } =
      input.action === 'broker'
        ? await db.rpc('save_broker', {
            p_name: input.name,
            p_id: (input.id ?? null) as string,
            p_request: requestId,
          })
        : await db.rpc('pay_broker', {
            p_broker: input.brokerId,
            p_day: input.paidOn,
            p_amount: input.amount,
            p_remarks: (input.remarks || null) as string,
            p_confirmed_balance: (input.confirmedBalance ?? null) as string,
            p_submission: input.submissionId,
            p_request: requestId,
          });
    if (error?.code === 'P0409')
      throw new AdministrativeHttpError(409, 'CONFLICT', error.message);
    if (error) throw mapRpcError(error);
    return NextResponse.json({ data }, { headers: adminResponseHeaders });
  } catch (e) {
    return handleApiError(e, requestId);
  }
}
