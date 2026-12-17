import pdfMake from 'pdfmake/build/pdfmake';
import fonts from 'pdfmake/build/vfs_fonts';
import type {
  Content,
  TDocumentDefinitions,
  TableCell,
} from 'pdfmake/interfaces';
import type { Report, Section, Value } from './types';

const brand = 'Demo Poultry App';
const green = '#184D40';
const muted = '#536C67';
// Bundle the renderer and Roboto together. Serverless functions can then
// render without a runtime node_modules tree or separate font files.
pdfMake.addVirtualFileSystem(fonts);
pdfMake.setUrlAccessPolicy(() => false);

function display(value: Value) {
  return String(value ?? '-').replace(
    /\bgera[\s._\p{Pd}]*(?:g[\s._\p{Pd}]*)?(?:poultry(?:[\s._\p{Pd}]*farm)?|eggs?)\b|\bgera[\s._\p{Pd}]*g\b/giu,
    brand,
  );
}

// Long identifiers, unspaced names and exact stock quantities must fit
// without widening the table or losing significant digits.
function wrapped(value: Value) {
  const text = display(value);
  const wordBreak = /\S{14}/.test(text) ? 'break-all' : 'normal';
  return { text, wordBreak } as const;
}

function section({ title, headers, rows, numeric = [] }: Section): Content {
  const cell = (value: Value, i: number, heading = false): TableCell => {
    return {
      ...wrapped(value),
      bold: heading,
      alignment: numeric.includes(i) ? 'right' : 'left',
      ...(heading ? { color: '#fff', fillColor: green } : {}),
    };
  };
  const fullRow = (text: string, heading: boolean) => [
    {
      text: display(text),
      colSpan: headers.length,
      bold: heading,
      fontSize: heading ? 12 : 10,
      color: heading ? green : muted,
      margin: [0, heading ? 5 : 2, 0, 2] as [number, number, number, number],
    },
    ...headers.slice(1).map(() => ''),
  ];
  return {
    margin: [0, 10, 0, 0],
    table: {
      headerRows: 2,
      keepWithHeaderRows: 1,
      dontBreakRows: true,
      widths: headers.map(() => '*'),
      body: [
        fullRow(title, true),
        headers.map((h, i) => cell(h, i, true)),
        ...(rows.length
          ? rows.map((row) => row.map((v, i) => cell(v, i)))
          : [fullRow('No matching records.', false)]),
      ],
    },
    layout: {
      hLineWidth: () => 0,
      vLineWidth: () => 0,
      paddingTop: () => 6,
      paddingBottom: () => 6,
      paddingLeft: () => 7,
      paddingRight: () => 7,
      fillColor: (i) => (i > 1 && i % 2 === 0 ? '#EFF5F2' : null),
    },
  };
}

export function pdfDefinition(
  title: string,
  report: Report,
  day: string,
): TDocumentDefinitions {
  const metrics = report.metrics ?? [];
  const summary: Content[] = [];
  for (let i = 0; i < metrics.length; i += 4) {
    summary.push({
      columnGap: 12,
      margin: [0, 10, 0, 0],
      columns: metrics.slice(i, i + 4).map(([label, value]) => ({
        stack: [
          { text: display(label), fontSize: 9, color: muted },
          {
            ...wrapped(value),
            bold: true,
            fontSize: 14,
            color: green,
            margin: [0, 2, 0, 0] as [number, number, number, number],
          },
        ],
      })),
    });
  }
  return {
    info: {
      title: display(title) + ' | ' + brand,
      author: brand,
      creator: brand,
      producer: brand,
    },
    pageSize: 'A4',
    pageOrientation: report.sections.some((s) => s.headers.length >= 7)
      ? 'landscape'
      : 'portrait',
    pageMargins: [36, 55, 36, 44],
    defaultStyle: {
      font: 'Roboto',
      color: '#1E3430',
      fontSize: 9.5,
      lineHeight: 1.15,
    },
    header: () => ({
      margin: [36, 24, 36, 0],
      columns: [
        { text: brand, color: green, bold: true, fontSize: 11 },
        {
          text: 'Generated ' + day + '  ·  IST',
          alignment: 'right',
          color: muted,
        },
      ],
    }),
    footer: (page, total) => ({
      margin: [36, 12, 36, 0],
      color: muted,
      fontSize: 9,
      columns: [
        { text: display(title) },
        { text: 'Page ' + page + ' of ' + total, alignment: 'right' },
      ],
    }),
    content: [
      { text: display(title), fontSize: 22, bold: true, color: green },
      ...(report.subtitle
        ? [{ ...wrapped(report.subtitle), color: muted, fontSize: 11 }]
        : []),
      ...summary,
      ...(report.note
        ? [
            {
              text: display(report.note),
              color: muted,
              margin: [0, 10, 0, 0],
            } as Content,
          ]
        : []),
      ...report.sections.map(section),
    ],
  };
}

export async function renderPdf(title: string, report: Report, day: string) {
  return pdfMake.createPdf(pdfDefinition(title, report, day)).getBuffer();
}
