import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { canReadReport, reportLinks } from '../../report-links';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@poultry/types';
import { optionalRange, periodReport } from './period';
import { eggSales, eggStock, receivables, trayLedger } from './ledgers';
import { pdfDefinition, renderPdf } from './render';
import { allRows, InvalidFilters, type Client, type Report } from './types';

const day = '2026-12-18';
const customer = '14522743-6135-4485-b22b-48646bfb07dc';

test('the hosted renderer works when CommonJS cannot require ESM dependencies', () => {
  // The external Node build of PDFKit requires an ESM-only fontkit at startup.
  // Reproduce the host's loading rules, even on newer local Node versions.
  const result = spawnSync(
    process.execPath,
    [
      '--no-experimental-require-module',
      '--import',
      'tsx',
      '--input-type=module',
      '--eval',
      `const { renderPdf } = await import(process.argv[1]);
       const bytes = await renderPdf('Tray activity', {
         subtitle: '2026-12-01 to 2026-12-18  ·  Demo Morning Market',
         metrics: [['Plastic issued', 28], ['Plastic outstanding now', 10]],
         sections: [{title:'Customer activity', headers:['Activity','Plastic change'], rows:[['Good',-11]]}],
       }, '2026-12-18');
       process.stdout.write(bytes.subarray(0, 5));`,
      pathToFileURL(__dirname + '/render.ts').href,
    ],
    { encoding: 'utf8' },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '%PDF-');
});

test('report downloads use distinct paths and the same read permissions as the hub', () => {
  const ids = new Set(reportLinks.map(({ href }) => href.split('/').at(-1)));
  assert.equal(ids.size, reportLinks.length);
  for (const link of reportLinks) {
    assert.equal(canReadReport(link, ['admin.access']), false);
    for (const permission of link.any) {
      const extra = 'also' in link ? link.also : [];
      assert.ok(canReadReport(link, [permission, ...extra]));
      for (const other of extra)
        assert.equal(
          canReadReport(link, [
            permission,
            ...extra.filter((p) => p !== other),
          ]),
          false,
        );
    }
  }
});

test('ledger exports keep the customer, include later pages and preserve exact totals once', async () => {
  const offsets: number[] = [];
  const db = {
    rpc(name: string, args: { p_offset: number }) {
      const offset = args.p_offset;
      offsets.push(offset);
      assert.equal(name, 'ledger_report');
      assert.deepEqual(args, {
        p_kind: 'sales',
        p_offset: offset,
        p_customer: customer,
        p_from: '2026-12-01',
        p_to: day,
      });
      const entries = Array.from({ length: offset === 0 ? 50 : 1 }, (_, i) => ({
        id: (offset + i).toString().padStart(8, '0') + customer.slice(8),
        sale_id: customer,
        customer: 'Sample',
        day,
        kind: 'Egg payment',
        remarks: 'x'.repeat(500),
        amount: '0.01',
        due_on: null,
        outstanding: null,
      }));
      return {
        data: {
          entries,
          count: 51,
          choices: [{ id: customer, name: 'Sample' }],
          summary: ['Payments received', '0.51'],
        },
      };
    },
  } as unknown as Client;
  const result = await periodReport(db, 'sales', {
    customer,
    from: '2026-12-01',
    to: day,
    page: '2',
  });
  assert.deepEqual(offsets, [0, 50]);
  assert.deepEqual(result.metrics, [['Payments received', '₹0.51']]);
  assert.match(result.subtitle ?? '', /Sample/);
  assert.equal(result.sections[0].rows.length, 51);
  assert.equal(
    result.sections[0].rows[50][2],
    'Egg payment\n' + 'x'.repeat(500),
  );
  assert.equal(result.sections[0].rows[50][6], '#00000050\nSale #14522743');
});

test('PDFs reject invalid dates, missing placements and incomplete or inconsistent pages', async () => {
  const db = {} as Client;
  await assert.rejects(
    periodReport(db, 'egg-production', { from: day, to: '2026-12-01' }),
    InvalidFilters,
  );
  await assert.rejects(periodReport(db, 'lay', {}), InvalidFilters);
  await assert.rejects(
    periodReport(db, 'sales', { customer: 'unknown' }),
    InvalidFilters,
  );
  await assert.rejects(
    allRows(async (start) => ({
      data: start ? [] : [1],
      count: 2,
      error: null,
    })),
    /Incomplete/,
  );
  await assert.rejects(
    allRows(async (start) => ({
      data: [1],
      count: start ? 3 : 2,
      error: null,
    })),
    /Incomplete/,
  );
  await assert.rejects(
    allRows(async () => ({ data: null, count: null, error: 'denied' })),
    /failed/,
  );
  assert.deepEqual(
    await allRows(async () => ({ data: [], count: 0, error: null })),
    [],
  );
});

test('PDF branding covers metadata and report data without changing source records', async () => {
  const report: Report = {
    subtitle: 'Gera G Poultry · Gera‑G Eggs · Gera Poultry',
    metrics: [['Total', '₹1,000.20']],
    sections: [
      {
        title: 'Payments',
        headers: ['Customer', 'Amount'],
        rows: [['Gera-G Eggs', '₹1,000.20']],
      },
      { title: 'Receivables', headers: ['Customer', 'Balance'], rows: [] },
    ],
  };
  const definition = pdfDefinition('Sales', report, day);
  assert.equal(definition.info?.author, 'Demo Poultry App');
  assert.equal(definition.info?.title, 'Sales | Demo Poultry App');
  const contents = JSON.stringify(definition.content);
  assert.doesNotMatch(contents, /gera/i);
  assert.match(contents, /Demo Poultry App/);
  assert.match(contents, /No matching records/);
  assert.match(contents, /₹1,000.20/);
  assert.equal(report.sections[0].rows[0][0], 'Gera-G Eggs');
  const bytes = await renderPdf('Sales', report, day);
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
  assert.match(bytes.toString('latin1'), /%%EOF\s*$/);
});

const range = { from: '2026-12-01', to: day };

test('optional export ranges accept one day, reject incomplete and invalid periods, and preserve all dates', () => {
  assert.equal(optionalRange({}), undefined);
  assert.deepEqual(optionalRange({ from: day, to: day }), {
    from: day,
    to: day,
  });
  for (const input of [
    { from: day },
    { to: day },
    { from: '2026-11-31', to: day },
    { from: day, to: range.from },
  ])
    assert.throws(() => optionalRange(input), InvalidFilters);
});

test('PDF ledgers use inclusive activity dates and keep stock and balance queries unbounded', async () => {
  const queries = new Map<string, URLSearchParams>();
  const db = createClient<Database>('http://localhost:54321', 'test', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (url, init) => {
        const { pathname, searchParams } = new URL(String(url));
        const table = pathname.split('/').at(-1)!;
        queries.set(table, searchParams);
        if (table === 'ledger_report') {
          const args = JSON.parse(String(init?.body));
          assert.equal(args.p_from, range.from);
          assert.equal(args.p_to, range.to);
          return Response.json({
            entries: [],
            count: 0,
            choices: [],
            summary: ['Plastic issued', '0'],
          });
        }
        if (table === 'egg_stock_settings')
          return Response.json({ include_dirty: false });
        const rows =
          table === 'get_customer_open_sales'
            ? ['2026-11-30', range.from, day, '2026-12-19'].map(
                (sold_on, i) => ({
                  sold_on,
                  id: String(i),
                  customer_name: 'Market',
                  due_on: day,
                  overdue: false,
                  total_amount: '2.00',
                  paid_amount: '0.75',
                  outstanding: '1.25',
                }),
              )
            : [];
        return Response.json(rows, {
          headers: { 'Content-Range': rows.length ? '0-3/4' : '*/0' },
        });
      },
    },
  });
  const eggs = await eggSales(db, {});
  assert.equal(eggs.subtitle, 'All dates');
  assert.deepEqual(queries.get('egg_sale_history')?.getAll('sold_on'), []);
  await eggSales(db, range);
  await eggStock(db, range);
  await trayLedger(db, range);
  const report = await receivables(db, range, day);
  assert.deepEqual(
    report.sections
      .find((s) => s.title === 'Open sales')
      ?.rows.map((r) => r[4]),
    [range.from, day],
  );
  assert.deepEqual(report.metrics?.slice(0, 2), [
    ['Matching sales', 2],
    ['Outstanding', '₹2.50'],
  ]);
  for (const [source, column] of [
    ['egg_sale_history', 'sold_on'],
    ['egg_storage_movements', 'moved_on'],
    ['customer_payment_history', 'paid_on'],
  ]) {
    assert.deepEqual(queries.get(source)?.getAll(column), [
      'gte.' + range.from,
      'lte.' + range.to,
    ]);
  }
  for (const table of [
    'get_customer_receivable_totals',
    'get_plastic_tray_balances',
    'get_egg_stock_by_location',
  ]) {
    assert.ok(queries.has(table));
    assert.doesNotMatch(String(queries.get(table)), /gte\.|lte\./);
  }
});

test('every printed page has an A4 media box, including continuation pages of wide tables', async () => {
  for (const count of [6, 9]) {
    const headers = Array.from({ length: count }, (_, i) => 'Field ' + i);
    const report = {
      subtitle: range.from + ' to ' + range.to,
      sections: [
        {
          title: 'Activity',
          headers,
          rows: Array.from({ length: 40 }, () => headers),
        },
      ],
    };
    const definition = pdfDefinition('Test', report, day, range);
    assert.deepEqual(definition.pageMargins, [36, 64, 36, 62]);
    assert.equal(typeof definition.header, 'function');
    if (typeof definition.header === 'function')
      assert.match(
        JSON.stringify(
          definition.header(2, 3, {
            width: 595,
            height: 842,
            orientation: 'portrait',
          }),
        ),
        /2026-12-01 to 2026-12-18/,
      );
    const bytes = await renderPdf('Test', report, day, range);
    const pages =
      bytes.toString('latin1').match(/\/MediaBox \[[^\]]+\]/g) ?? [];
    assert.ok(pages.length > 1);
    for (const box of pages)
      assert.equal(
        box,
        count === 6
          ? '/MediaBox [0 0 595.28 841.89]'
          : '/MediaBox [0 0 841.89 595.28]',
      );
  }
});
