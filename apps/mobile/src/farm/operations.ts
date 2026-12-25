import type { ApiClient } from '@poultry/api-client';
import {
  operationGrants,
  ingredientPurchaseRequestSchema,
  otherPurchasesRequestSchema,
  expenseRequestSchema,
  eggStockRequestSchema,
  eggSalesRequestSchema,
  feedDistributionRequestSchema,
  type OperationData,
  type OperationView,
  type FarmSetupRecord,
} from '@poultry/validation';
import {
  dispatchSplit,
  dispatchTotal,
  type DispatchRates,
  addDays,
  eggCount,
  calculate,
} from '@poultry/validation/quantities';
import { farmDate } from './date';

export const entries = {
  ingredient: 'Buy ingredients',
  medicine: 'Buy medicines',
  vaccine: 'Buy vaccines',
  paper: 'Buy paper trays',
  eggPurchase: 'Buy eggs',
  eggSale: 'Sell eggs',
  feedSale: 'Sell feed',
  payment: 'Record payment',
  tray: 'Return plastic trays',
  expense: 'Record expense',
} as const;
export type Entry = keyof typeof entries;
export const reports = {
  ingredients: 'Ingredients and receipts',
  production: 'Mill stock and batches',
  receivables: 'Customer balances and dues',
  trays: 'Plastic tray balances',
  expenses: 'Expense history',
  eggSales: 'Egg sales',
  feedSales: 'Feed sales',
} as const;
export type Report = keyof typeof reports;
export function allowed(view: OperationView, permissions: string[]) {
  return (
    permissions.includes(operationGrants[view]) &&
    (view !== 'eggPurchase' || permissions.includes('farm.setup.read'))
  );
}
export const needsSupplier = (v: Entry) =>
  v === 'ingredient' || v === 'medicine' || v === 'vaccine' || v === 'paper';
export function emptyEntry() {
  return {
    customer: '',
    item: '',
    supplier: '',
    date: farmDate(),
    amount: '',
    quantity: '',
    price: '',
    priceMode: 'total',
    priceSource: 'total',
    broker: 'direct',
    brokerageMethod: 'fixed',
    brokerageValue: '',
    packaging: '',
    paperPrice: '',
    loosePrice: '',
    trays: '',
    loose: '',
    plastic: '',
    paper: '',
    source: '',
    term: '',
    days: '',
    due: '',
    kind: '',
    method: '',
    remarks: '',
  };
}
export type Draft = ReturnType<typeof emptyEntry>;
export function editEntry(d: Draft, key: keyof Draft, value: string): Draft {
  if (d[key] === value && !(key === 'amount' && d.priceMode !== d.priceSource))
    return d;
  return {
    ...d,
    [key]: value,
    ...(key === 'amount' ? { priceSource: d.priceMode } : {}),
    ...(key === 'item' || key === 'customer'
      ? { price: '', paperPrice: '', loosePrice: '' }
      : {}),
    ...(key === 'packaging' ? { plastic: '', paper: '' } : {}),
    ...(key === 'trays' && Number(value) < 2 && d.packaging === 'mixed'
      ? { packaging: '', plastic: '' }
      : {}),
    ...(key === 'date' || key === 'term' ? { due: '', days: '' } : {}),
  };
}
export const terms = [
  { id: 'today', name: 'Same day' },
  { id: 'tomorrow', name: 'Next day' },
  { id: 'credit', name: 'Credit days' },
  { id: 'custom', name: 'Custom due date' },
];
const integer = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v) : NaN);
export function eggDispatch(d: Draft, count: number) {
  const split = dispatchSplit(count, d.packaging, d.plastic);
  const rates: DispatchRates = {};
  if (split.plastic) rates.plastic = d.price.trim();
  if (split.paper) rates.paper = d.paperPrice.trim();
  if (split.loose) rates.loose = d.loosePrice.trim();
  return { ...split, rates };
}

export function salePreview(view: Entry, d: Draft) {
  const count = eggCount(
    String(integer(d.trays || '0')),
    String(integer(d.loose || '0')),
  );
  const qty = view === 'eggSale' ? String(count ?? '') : d.quantity.trim();
  const days =
    d.term === 'credit' ? integer(d.days) : d.term === 'tomorrow' ? 1 : 0;
  const due = d.term === 'custom' ? d.due : d.term ? addDays(d.date, days) : '';
  const split = eggDispatch(d, count ?? 0);
  return {
    count,
    qty,
    due,
    total:
      view === 'eggSale'
        ? dispatchTotal(
            count ?? 0,
            split.plastic ?? 0,
            split.paper ?? 0,
            split.rates,
          )
        : calculate(qty, d.price.trim(), 'price'),
  };
}

export function parseOperation(view: Entry, input: unknown) {
  switch (view) {
    case 'ingredient': {
      const r = ingredientPurchaseRequestSchema.safeParse(input);
      if (r.success && r.data.action === 'purchase') return r.data;
      break;
    }
    case 'medicine':
    case 'vaccine': {
      const r = otherPurchasesRequestSchema.safeParse(input);
      if (
        r.success &&
        r.data.action === 'medicinePurchase' &&
        r.data.itemType === view
      )
        return r.data;
      break;
    }
    case 'expense': {
      const r = expenseRequestSchema.safeParse(input);
      if (r.success && r.data.action === 'expense') return r.data;
      break;
    }
    case 'eggPurchase': {
      const r = eggStockRequestSchema.safeParse(input);
      if (r.success && r.data.action === 'purchase') return r.data;
      break;
    }
    case 'feedSale': {
      const r = feedDistributionRequestSchema.safeParse(input);
      if (r.success && r.data.action === 'sale') return r.data;
      break;
    }
    default: {
      const r = eggSalesRequestSchema.safeParse(input);
      if (
        r.success &&
        ((view === 'paper' && r.data.action === 'paperPurchase') ||
          (view === 'eggSale' &&
            r.data.action === 'sale' &&
            'plasticTrayCount' in r.data) ||
          (view === 'payment' && r.data.action === 'payment') ||
          (view === 'tray' &&
            r.data.action === 'plasticTray' &&
            r.data.kind !== 'adjustment'))
      )
        return r.data;
    }
  }
  return null;
}
export type OperationRequest = NonNullable<ReturnType<typeof parseOperation>>;
export function prepareOperation(
  view: Entry,
  d: Draft,
  setup: OperationData,
  suppliers: FarmSetupRecord[],
  submissionId: string,
): OperationRequest | string {
  if (view !== setup.view) return 'Reload the form.';
  const item = setup.items.find((x) => x.id === d.item);
  if (needsSupplier(view) && !suppliers.some((s) => s.id === d.supplier))
    return 'Choose an available supplier.';
  if (view !== 'paper' && view !== 'tray' && !item)
    return 'Choose an available item.';
  const sale = view === 'eggSale' || view === 'feedSale';
  if (
    (sale || view === 'tray') &&
    !setup.customers.some((c) => c.id === d.customer)
  )
    return 'Choose a customer.';
  const purchase = {
    supplierId: d.supplier,
    purchasedOn: d.date,
    purchaseCost: d.amount.trim(),
    submissionId,
  };
  let payload: unknown;
  switch (view) {
    case 'ingredient':
      if (
        d.broker !== 'direct' &&
        !setup.brokers?.some((b) => b.id === d.broker)
      )
        return 'Choose an available broker or direct purchase.';
      payload = {
        ...purchase,
        ...(d.priceSource === 'rate'
          ? { purchaseCost: undefined, materialRate: d.amount.trim() }
          : {}),
        ...(d.broker !== 'direct'
          ? {
              brokerage: {
                brokerId: d.broker,
                method: d.brokerageMethod,
                value: d.brokerageValue.trim(),
              },
            }
          : {}),
        action: 'purchase',
        ingredientId: d.item,
        quantityKg: d.quantity.trim(),
      };
      break;
    case 'medicine':
    case 'vaccine':
      payload = {
        ...purchase,
        action: 'medicinePurchase',
        itemId: d.item,
        itemType: view,
        ...(d.quantity.trim() ? { quantity: d.quantity.trim() } : {}),
      };
      break;
    case 'paper':
      payload = {
        ...purchase,
        action: 'paperPurchase',
        quantity: integer(d.quantity),
      };
      break;
    case 'eggPurchase':
      payload = {
        action: 'purchase',
        sourceName: d.source,
        gradeId: d.item,
        purchasedOn: d.date,
        eggCount: integer(d.quantity),
        purchaseCost: d.amount.trim(),
        submissionId,
      };
      break;
    case 'expense':
      payload = {
        action: 'expense',
        categoryId: d.item,
        amount: d.amount.trim(),
        expenseDate: d.date,
        paymentMethod: d.method,
        ...(d.remarks.trim() ? { remarks: d.remarks } : {}),
        submissionId,
      };
      break;
    case 'payment':
      if (
        item?.available &&
        calculate(item.available, d.amount.trim(), 'subtract')?.startsWith('-')
      )
        return 'Payment exceeds the outstanding balance.';
      payload = {
        action: 'payment',
        saleId: d.item,
        ...(d.remarks.trim() ? { remarks: d.remarks.trim() } : {}),
        paidOn: d.date,
        amount: d.amount.trim(),
        submissionId,
      };
      break;
    case 'tray':
      payload = {
        action: 'plasticTray',
        customerId: d.customer,
        recordedOn: d.date,
        kind: d.kind,
        quantity: integer(d.quantity),
        submissionId,
      };
      break;
    case 'eggSale':
    case 'feedSale': {
      const { count, qty, due, total } = salePreview(view, d);
      if (view === 'eggSale' && !count)
        return 'Enter trays and 0 to 29 loose eggs, with a positive total.';
      const dispatch = eggDispatch(d, count ?? 0);
      if (view === 'eggSale' && dispatch.plastic === undefined)
        return 'Choose packaging and split all full trays between plastic and paper.';
      if (!due || due < d.date || !terms.some((t) => t.id === d.term))
        return 'Choose terms and a due date on or after the sale date.';
      if (!total || total === '0.00')
        return 'Enter a positive quantity and agreed rate.';
      if (
        item?.available &&
        calculate(item.available, qty, 'subtract')?.startsWith('-')
      )
        return 'The sale exceeds available stock. Refresh before trying again.';
      const fields = {
        action: 'sale',
        customerId: d.customer,

        soldOn: d.date,
        dueOn: due,
        terms:
          d.term === 'credit'
            ? d.days + ' days'
            : terms.find((t) => t.id === d.term)?.name,
        submissionId,
      };
      payload =
        view === 'eggSale'
          ? {
              ...fields,
              gradeId: d.item,
              eggCount: count,
              plasticTrayCount: dispatch.plastic,
              paperTrayCount: dispatch.paper,
              rates: dispatch.rates,
            }
          : {
              ...fields,
              unitPrice: d.price.trim(),
              formulaId: d.item,
              quantityKg: qty,
            };
      break;
    }
  }
  return (
    parseOperation(view, payload) ??
    (view === 'payment'
      ? 'Enter a positive payment with at most two decimal places.'
      : 'Check all required fields. Use whole counts and plain decimal amounts.')
  );
}
export async function postOperation(
  api: ApiClient,
  r: OperationRequest,
  signal: AbortSignal,
) {
  switch (r.action) {
    case 'purchase':
      if ('ingredientId' in r)
        return api.recordIngredientPurchase(r, { signal });
      {
        const result = await api.recordEggStock(r, { signal });
        if (!('id' in result)) throw Error('Missing receipt');
        return result;
      }
    case 'medicinePurchase':
      return api.recordOtherPurchase(r, { signal });
    case 'expense':
      return api.recordExpense(r, { signal });
    case 'sale':
      if ('formulaId' in r) return api.recordFeedDistribution(r, { signal });
      return api.recordEggSaleActivity(r, { signal });
    default:
      return api.recordEggSaleActivity(r, { signal });
  }
}
