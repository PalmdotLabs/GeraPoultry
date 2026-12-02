import { notFound, redirect } from 'next/navigation';
import { AdminPanel } from '@/components/admin/admin-panel';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { FarmListRetry } from '@/components/admin/farm-list-controls';
import { CustomerForm } from '@/components/admin/egg-sales-forms';
import { EggStockSettingsForm } from '@/components/admin/egg-stock-forms';
import { ExpenseCategoryForm } from '@/components/admin/expense-forms';
import {
  IngredientSetupForm,
  SupplierForm,
} from '@/components/admin/ingredient-purchase-forms';
import { MedicineSetupForm } from '@/components/admin/other-purchase-forms';
import { EmptyRecords } from '@/components/admin/empty-records';
import { PageHeader } from '@/components/admin/page-header';
import { WorkspaceAction } from '@/components/admin/workspace-actions';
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

  if (section === 'egg-stock') {
    const { data, error } = await access.supabase
      .from('egg_stock_settings')
      .select('include_dirty')
      .single();
    return (
      <>
        <PageHeader
          title="Egg stock rules"
          description="Choose whether dirty or stained eggs count in stock totals."
          actions={
            <WorkspaceAction href="/settings">Back to settings</WorkspaceAction>
          }
        />
        {error ? (
          <FarmListRetry
            title="Could not load egg stock rules"
            message="Try again."
          />
        ) : (
          <AdminPanel className="max-w-2xl">
            <EggStockSettingsForm includeDirty={data.include_dirty} />
          </AdminPanel>
        )}
      </>
    );
  }

  const { title, label, form: AddForm } = directories[section];
  const adding = query.entry === 'new';
  const editing =
    section === 'ingredients' && typeof query.ingredient === 'string';
  return (
    <>
      <PageHeader
        title={adding ? label : editing ? 'Edit low stock threshold' : title}
        description={
          section === 'ingredients'
            ? 'Manage feed ingredients and their low-stock thresholds.'
            : `Manage ${title.toLowerCase()} used in daily records.`
        }
        actions={
          <>
            <WorkspaceAction href={adding || editing ? path : '/settings'}>
              {adding || editing
                ? `Back to ${title.toLowerCase()}`
                : 'Back to settings'}
            </WorkspaceAction>
            {!adding && !editing && (
              <WorkspaceAction href={`${path}?entry=new`} primary>
                {label}
              </WorkspaceAction>
            )}
          </>
        }
      />
      {adding ? (
        <AdminPanel className="max-w-2xl">
          <AddForm />
        </AdminPanel>
      ) : (
        <DirectoryRecords
          db={access.supabase}
          section={section}
          ingredient={editing ? query.ingredient : undefined}
        />
      )}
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
    const selected = data.find(({ id }) => id === ingredient);
    if (ingredient)
      return selected ? (
        <AdminPanel className="max-w-2xl">
          <h2 className="text-lg font-semibold">{selected.name}</h2>
          <IngredientSetupForm key={selected.id} ingredient={selected} />
        </AdminPanel>
      ) : (
        <EmptyRecords>This ingredient is unavailable.</EmptyRecords>
      );
    return (
      <AdminPanel>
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
                <WorkspaceAction
                  href={`/settings/ingredients?ingredient=${id}`}
                >
                  Edit threshold
                </WorkspaceAction>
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
