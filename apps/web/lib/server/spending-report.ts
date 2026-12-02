import {
  reportDateSchema,
  spendingRecordTypeSchema,
} from '@poultry/validation';
import { currentFarmDate } from './report-date';

export const spendingPageSize = 50;

export const purchaseReportCategories = [
  { id: 'ingredient', name: 'Feed ingredients' },
  { id: 'medicine', name: 'Medicine' },
  { id: 'vaccine', name: 'Vaccine' },
  { id: 'chick', name: 'Chicks' },
  { id: 'egg', name: 'Eggs' },
  { id: 'paper', name: 'Paper trays' },
];

const expenseKey =
  /^expense:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export type SpendingSearch = Record<string, string | string[] | undefined>;
type SpendingFilters = {
  from: string;
  to: string;
  category: string;
  page: number;
};

export function resolveSpendingFilters(input: SpendingSearch) {
  const today = currentFarmDate();
  const from = input.from ?? `${today.slice(0, 7)}-01`;
  const to = input.to ?? today;
  const category = input.category ?? '';
  const rawPage = input.page ?? '1';

  if (
    typeof from !== 'string' ||
    typeof to !== 'string' ||
    !reportDateSchema.safeParse(from).success ||
    !reportDateSchema.safeParse(to).success ||
    from > to
  )
    return { error: 'Choose a valid start and end date.', from, to, category };
  if (
    typeof category !== 'string' ||
    (category !== '' &&
      !purchaseReportCategories.some(({ id }) => id === category) &&
      !expenseKey.test(category))
  )
    return { error: 'Choose a valid spending category.', from, to, category };

  const page =
    typeof rawPage === 'string' && /^[1-9][0-9]*$/.test(rawPage)
      ? Number(rawPage)
      : NaN;
  if (!Number.isInteger(page) || (page - 1) * spendingPageSize > 2_147_483_647)
    return { error: 'Choose a valid report page.', from, to, category };
  return { filters: { from, to, category, page } };
}

export function spendingQuery({ from, to, category, page }: SpendingFilters) {
  const query = new URLSearchParams({ from, to });
  if (category) query.set('category', category);
  if (page > 1) query.set('page', String(page));
  return query.toString();
}

export function spendingCategoryName(key: string, name: string) {
  return key.startsWith('expense:') ? `Expense · ${name}` : name;
}

export const spendingSources: Record<
  ReturnType<typeof spendingRecordTypeSchema.parse>,
  string
> = {
  ingredient: '/ingredient-purchases',
  medicine: '/medicine-purchases',
  vaccine: '/medicine-purchases',
  chick: '/chick-purchases',
  egg: '/egg-purchases',
  paper: '/paper-tray-purchases',
  expense: '/expenses',
};
