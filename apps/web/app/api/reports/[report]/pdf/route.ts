import {
  canReadReport,
  reportLinks,
  type ReportLink,
} from '@/lib/report-links';
import { feedProductionWindow } from '@/lib/feed-mill-overview';
import {
  AdministrativeHttpError,
  adminResponseHeaders,
  handleApiError,
  requireAdministrativeAccess,
  type AdministrativeContext,
} from '@/lib/server/admin-api';
import { currentFarmDate } from '@/lib/server/report-date';
import { periodReport } from '@/lib/server/report-pdf/period';
import {
  feedStock,
  production,
  ingredients,
  feedHistory,
} from '@/lib/server/report-pdf/feed';
import { flockReport } from '@/lib/server/report-pdf/flocks';
import {
  eggSales,
  eggStock,
  receivables,
  trayLedger,
} from '@/lib/server/report-pdf/ledgers';
import {
  InvalidFilters,
  type Filters,
  type Report,
} from '@/lib/server/report-pdf/types';

async function readReport(
  access: AdministrativeContext,
  path: ReportLink['href'],
  input: Filters,
  today: string,
): Promise<Report> {
  const {
    supabase: db,
    session: { permissions },
  } = access;
  const month = { from: today.slice(0, 8) + '01', to: today };
  const range =
    input.from === undefined && input.to === undefined
      ? { ...input, ...month }
      : input;
  switch (path) {
    case '/reports/egg-production':
      return periodReport(db, 'egg-production', input);
    case '/reports/flock-mortality':
      return periodReport(db, 'flock-mortality', input);
    case '/reports/lay':
      return periodReport(db, 'lay', range);
    case '/reports/trays':
      return periodReport(db, 'trays', range);
    case '/reports/sales':
      return periodReport(db, 'sales', range);
    case '/reports/spending':
      return periodReport(db, 'spending', range);
    case '/reports/feed-stock':
      return feedStock(
        db,
        input.from === undefined && input.to === undefined
          ? feedProductionWindow(today)
          : input,
        permissions,
      );
    case '/flocks':
      return flockReport(access, input, today);
    case '/ingredient-stock':
      return ingredients(db, input);
    case '/feed-production':
      return production(db, input);
    case '/feed-sales':
      return feedHistory(db, input, true);
    case '/feed-distribution':
      return feedHistory(db, input, false);
    case '/egg-sales':
      return eggSales(db, input);
    case '/egg-stock':
      return eggStock(db, input);
    case '/receivables':
      return receivables(db, input, today);
    case '/tray-ledger':
      return trayLedger(db, input);
  }
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ report: string }> },
) {
  const requestId = crypto.randomUUID();
  try {
    const access = await requireAdministrativeAccess(request, 'admin.access', {
      requestId,
    });
    const { report } = await params;
    const link = reportLinks.find(
      (item) => item.href.split('/').at(-1) === report,
    );
    if (!link)
      throw new AdministrativeHttpError(404, 'NOT_FOUND', 'Unknown report.');
    const search = new URL(request.url).searchParams;
    const input = Object.fromEntries(search);
    const { permissions } = access.session;
    if (
      !canReadReport(link, permissions) ||
      (link.href === '/flocks' &&
        input.date &&
        !permissions.includes('eggs.collection.read')) ||
      (link.href === '/reports/spending' &&
        input.category &&
        !permissions.includes(
          input.category.startsWith('expense:')
            ? 'expenses.read'
            : 'purchases.read',
        ))
    ) {
      throw new AdministrativeHttpError(
        403,
        'FORBIDDEN',
        'Report access required.',
      );
    }
    if (Object.keys(input).length !== search.size) throw new InvalidFilters();
    const today = currentFarmDate();
    const data = await readReport(access, link.href, input, today);
    const title =
      link.href === '/flocks'
        ? input.flock
          ? input.date
            ? 'Hen-day production'
            : 'Flock counts and mortality'
          : 'Flock counts'
        : link.title;
    const { renderPdf } = await import('@/lib/server/report-pdf/render');
    const period =
      input.from && input.to ? { from: input.from, to: input.to } : undefined;
    const bytes = await renderPdf(title, data, today, period);
    const fileDates = period ? period.from + '-to-' + period.to : today;
    return new Response(new Uint8Array(bytes), {
      headers: {
        ...adminResponseHeaders,
        'Content-Type': 'application/pdf',
        'Content-Disposition':
          'attachment; filename="demo-poultry-app-' +
          report +
          '-' +
          fileDates +
          '.pdf"',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    return handleApiError(
      error instanceof InvalidFilters
        ? new AdministrativeHttpError(
            400,
            'VALIDATION_ERROR',
            'Check the report filters.',
          )
        : error,
      requestId,
    );
  }
}
