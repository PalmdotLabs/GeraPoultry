import { notFound, redirect } from 'next/navigation';
import { AdminPanel } from '@/components/admin/admin-panel';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { FarmListRetry } from '@/components/admin/farm-list-controls';
import { CustomerForm } from '@/components/admin/egg-sales-forms';
import { ExpenseCategoryForm } from '@/components/admin/expense-forms';
import {
  IngredientSetupForm,
  SupplierForm,
} from '@/components/admin/ingredient-purchase-forms';
import { MedicineSetupForm } from '@/components/admin/other-purchase-forms';
import { EmptyRecords } from '@/components/admin/empty-records';
import { PageHeader } from '@/components/admin/page-header';
import Link from 'next/link';
import { WorkspaceOverlay } from '@/components/admin/workspace-overlay';
import {
  getCookieSession,
  type AuthenticatedSession,
} from '@/lib/server/session-context';

const directories = {
  suppliers: {
    table: 'suppliers',
    title: 'Suppliers',
    label: 'Add supplier',
    form: SupplierForm,
  },
  customers: {
    table: 'customers',
    title: 'Customers',
    label: 'Add customer',
    form: CustomerForm,
  },
  ingredients: {
    table: 'feed_ingredients',
    title: 'Ingredients',
    label: 'Add ingredient',
    form: IngredientSetupForm,
  },
  medicines: {
    table: 'medicines',
    title: 'Medicines',
    label: 'Add medicine',
    form: MedicineSetupForm,
  },
  'expense-categories': {
    table: 'expense_categories',
    title: 'Expense categories',
    label: 'Add category',
    form: ExpenseCategoryForm,
  },
} as const;

function isDirectory(section: string): section is keyof typeof directories {
  return Object.hasOwn(directories, section);
}

export default async function SettingsSectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ entry?: string; ingredient?: string }>;
}) {
  const [{ section }, query, access] = await Promise.all([
    params,
    searchParams,
    getCookieSession(),
  ]);
  if (section !== 'egg-stock' && !isDirectory(section)) notFound();
  const path = `/settings/${section}`;
  if (access.status === 'unauthenticated')
    redirect(`/login?next=${encodeURIComponent(path)}`);
  if (
    access.status !== 'authenticated' ||
    !access.session.roles.some(({ code }) => code === 'admin')
  )
    return <AdminForbiddenState />;

  if (section === 'egg-stock') redirect('/settings#egg-stock-rules');

  const { title, label, form: AddForm } = directories[section];
  return (
    <>
      <Link className="text-sm text-primary hover:underline" href="/settings">
        Settings
      </Link>
      <PageHeader
        title={title}
        description={
          section === 'ingredients'
            ? 'Manage feed ingredients and their low-stock thresholds.'
            : `Manage ${title.toLowerCase()} used in daily records.`
        }
        actions={
          <WorkspaceOverlay
            title={label}
            trigger={label}
            primary
            entryHref={`${path}?entry=new`}
            closeHref={path}
          >
            <AddForm />
          </WorkspaceOverlay>
        }
      />
      <DirectoryRecords
        db={access.supabase}
        section={section}
        ingredient={query.ingredient}
      />
    </>
  );
}

async function DirectoryRecords({
  db,
  section,
  ingredient,
}: {
  db: AuthenticatedSession['supabase'];
  section: keyof typeof directories;
  ingredient?: string;
}) {
  if (section === 'ingredients') {
    const { data, error } = await db
      .from('feed_ingredients')
      .select('id,name,low_stock_kg')
      .order('name');
    if (error)
      return (
        <FarmListRetry
          title="Could not load ingredients"
          message="Try again."
        />
      );
    return (
      <AdminPanel>
        {ingredient && !data.some(({ id }) => id === ingredient) && (
          <WorkspaceOverlay
            title="Edit low stock threshold"
            entryHref={`/settings/ingredients?ingredient=${encodeURIComponent(ingredient)}`}
            closeHref="/settings/ingredients"
          >
            <EmptyRecords>This ingredient is unavailable.</EmptyRecords>
          </WorkspaceOverlay>
        )}
        {data.length ? (
          <ul className="divide-y">
            {data.map(({ id, name, low_stock_kg }) => (
              <li
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                key={id}
              >
                <div>
                  <p className="font-medium">{name}</p>
                  <p className="text-sm text-muted-foreground">
                    {low_stock_kg === null
                      ? 'Threshold off'
                      : `Low stock below ${low_stock_kg} kg`}
                  </p>
                </div>
                <WorkspaceOverlay
                  title="Edit low stock threshold"
                  trigger="Edit threshold"
                  entryHref={`/settings/ingredients?ingredient=${id}`}
                  closeHref="/settings/ingredients"
                >
                  <p>{name}</p>
                  <IngredientSetupForm ingredient={{ name, low_stock_kg }} />
                </WorkspaceOverlay>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyRecords>No ingredients added yet.</EmptyRecords>
        )}
      </AdminPanel>
    );
  }
  const { table, title } = directories[section];
  const { data, error } = await db.from(table).select('id,name').order('name');
  if (error)
    return (
      <FarmListRetry
        title={`Could not load ${title.toLowerCase()}`}
        message="Try again."
      />
    );
  return (
    <AdminPanel>
      {data.length ? (
        <ul className="divide-y">
          {data.map(({ id, name }) => (
            <li key={id} className="py-2 first:pt-0 last:pb-0">
              {name}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyRecords>No {title.toLowerCase()} added yet.</EmptyRecords>
      )}
    </AdminPanel>
  );
}
