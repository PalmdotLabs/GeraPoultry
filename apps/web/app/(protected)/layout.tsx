import { AdministrationNavigation } from '@/components/admin/administration-navigation';
import {
  BarChart3,
  Warehouse,
  Boxes,
  ClipboardList,
  Egg,
  Factory,
  House,
  LogOut,
  Settings,
  ShoppingBasket,
  Sprout,
  Syringe,
  UserRound,
  Wallet,
} from 'lucide-react';
import { AdministrationMenu } from '@/components/admin/administration-menu';
import { AdminPanel } from '@/components/admin/admin-panel';
import { Button } from '@/components/ui/button';
import type { ReactNode } from 'react';
import { headers } from 'next/headers';
import Link from 'next/link';
import { reportPermissions } from '@/lib/report-links';
import { redirect } from 'next/navigation';
import {
  AdministrationLink,
  NavigationNotice,
} from '@/components/admin/administration-link';
import { BrandLogo } from '@/components/brand-logo';
import { getCookieSession } from '@/lib/server/session-context';
import { safeLocalDestination } from '@/lib/navigation';

function SignOutButton() {
  return (
    <form action="/auth/sign-out" method="post">
      <Button
        variant="ghost"
        type="submit"
        className="shrink-0 text-muted-foreground"
      >
        <LogOut aria-hidden="true" /> Sign out
      </Button>
    </form>
  );
}

function ForbiddenState({ inactive }: { inactive: boolean }) {
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <AdminPanel className="max-w-xl gap-4" role="alert">
        <h1>
          {inactive
            ? 'This account is inactive'
            : 'Administrator access required'}
        </h1>
        <p className="text-sm text-muted-foreground">
          {inactive
            ? 'Contact your workspace administrator to activate your profile.'
            : 'Contact your workspace administrator if you need access to farm administration.'}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <SignOutButton />
          <Button asChild variant="ghost">
            <Link href="/login">Return to sign in</Link>
          </Button>
        </div>
      </AdminPanel>
    </main>
  );
}

function WorkspaceNavigation({
  permissions,
  isAdmin,
}: {
  permissions: string[];
  isAdmin: boolean;
}) {
  const can = (...codes: string[]) =>
    codes.some((code) => permissions.includes(code));
  const purchases = can('purchases.read', 'purchases.create');
  const finances = can('payments.create', 'receivables.read');
  const settings =
    isAdmin || can('farm.setup.read', 'users.read', 'roles.read', 'audit.read');
  const top = [{ href: '/dashboard', label: 'Dashboard', icon: <House /> }];
  const groups = [
    {
      label: 'Farm',
      links: [
        can('farm.setup.read') && {
          href: '/sheds',
          label: 'Sheds',
          icon: <Warehouse />,
        },
        can('flocks.read', 'flocks.create') && {
          href: '/flocks',
          label: 'Flocks',
          icon: <Sprout />,
        },
        can('flocks.read') &&
          can('farm.setup.read') && {
            href: '/flocks/shed-vaccinations',
            label: 'Shed vaccinations',
            icon: <Syringe />,
          },
      ],
    },
    {
      label: 'Eggs',
      links: [
        can('eggs.collection.read', 'eggs.collection.create') && {
          href: '/egg-collections',
          label: 'Egg collection',
          icon: <Egg />,
        },
        can('eggs.stock.read', 'eggs.stock.move') && {
          href: '/egg-stock',
          label: 'Egg stock',
          icon: <Boxes />,
        },
        can('eggs.sales.read', 'eggs.sales.create') && {
          href: '/egg-sales',
          label: 'Egg sales',
          icon: <ShoppingBasket />,
        },
        can('trays.read', 'trays.create') && {
          href: '/tray-ledger',
          label: 'Tray ledger',
          icon: <ClipboardList />,
        },
      ],
    },
    {
      label: 'Feed Mill',
      links: [
        can(
          'purchases.read',
          'feed.formulas.read',
          'feed.formulas.manage',
          'feed.production.read',
          'feed.production.create',
          'feed.distribution.read',
          'feed.distribution.create',
          'feed.sales.read',
          'feed.sales.create',
        ) && { href: '/feed-mill', label: 'Mill overview', icon: <Factory /> },
        can('purchases.read') && {
          href: '/ingredient-stock',
          label: 'Ingredient stock',
          icon: <Boxes />,
        },
        can('feed.formulas.read', 'feed.formulas.manage') && {
          href: '/feed-formulas',
          label: 'Formulas',
          icon: <ClipboardList />,
        },
        can('feed.production.read', 'feed.production.create') && {
          href: '/feed-production',
          label: 'Production',
          icon: <Factory />,
        },
        can('feed.distribution.read', 'feed.distribution.create') && {
          href: '/feed-distribution',
          label: 'Feed distribution',
          icon: <Boxes />,
        },
        can('feed.sales.read', 'feed.sales.create') && {
          href: '/feed-sales',
          label: 'Feed sales',
          icon: <ShoppingBasket />,
        },
      ],
    },
    {
      label: 'Purchases',
      links: [
        can('purchases.read') && {
          href: '/purchases',
          label: 'Purchase register',
          icon: <ClipboardList />,
        },
        purchases && {
          href: '/other-purchases',
          label: 'Purchase types',
          icon: <ShoppingBasket />,
        },
        purchases && {
          href: '/ingredient-purchases',
          label: 'Ingredients',
          icon: <ShoppingBasket />,
        },
        purchases && {
          href: '/medicine-purchases',
          label: 'Medicines and vaccines',
          icon: <Syringe />,
        },
        purchases && {
          href: '/chick-purchases',
          label: 'Chicks',
          icon: <Sprout />,
        },
        purchases && { href: '/egg-purchases', label: 'Eggs', icon: <Egg /> },
        purchases && {
          href: '/paper-tray-purchases',
          label: 'Paper trays',
          icon: <Boxes />,
        },
      ],
    },
    {
      label: 'Finance',
      links: [
        can('expenses.read', 'expenses.create') && {
          href: '/expenses',
          label: 'Expenses',
          icon: <Wallet />,
        },
        can('brokers.read', 'brokers.manage') && {
          href: '/brokers',
          label: 'Brokers',
          icon: <Wallet />,
        },
        finances && {
          href: '/receivables',
          label: 'Receivables',
          icon: <ClipboardList />,
        },
      ],
    },
    {
      label: 'Reporting',
      links: [
        isAdmin && {
          href: '/corrections',
          label: 'Corrections and reversals',
          icon: <ClipboardList />,
        },
        can(...reportPermissions) && {
          href: '/reports',
          label: 'Reports',
          icon: <BarChart3 />,
        },
      ],
    },
    {
      label: 'Administration',
      links: [
        settings && {
          href: '/settings',
          label: 'Settings',
          icon: <Settings />,
        },
        can('farm.setup.read') && {
          href: '/farm-setup',
          label: 'Farm setup',
          icon: <Sprout />,
        },
        can('users.read') && {
          href: '/users',
          label: 'Users',
          icon: <ClipboardList />,
        },
        can('roles.read') && {
          href: '/roles',
          label: 'Roles',
          icon: <ClipboardList />,
        },
        can('audit.read') && {
          href: '/audit-events',
          label: 'Audit history',
          icon: <ClipboardList />,
        },
      ],
    },
  ] as const;
  const visibleGroups = groups
    .map((group) => ({
      label: group.label,

      links: group.links.filter((link) => link !== false),
    }))
    .filter(({ links }) => links.length);
  return <AdministrationNavigation top={top} groups={visibleGroups} />;
}

export default async function ProtectedLayout({
  children,
}: {
  children: ReactNode;
}) {
  const result = await getCookieSession();

  if (result.status === 'unauthenticated') {
    const requestHeaders = await headers();
    const destination = safeLocalDestination(
      requestHeaders.get('x-fieldbook-request-path'),
    );
    redirect(`/login?next=${encodeURIComponent(destination)}`);
  }

  if (result.status === 'forbidden') {
    return <ForbiddenState inactive />;
  }

  if (!result.session.permissions.includes('admin.access')) {
    return <ForbiddenState inactive={false} />;
  }

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <a
        href="#main-content"
        className="sr-only z-50 rounded-md bg-card p-3 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <aside className="workspace-rail relative flex flex-col gap-5 border-b p-4 lg:sticky lg:top-0 lg:h-dvh lg:border-r lg:border-b-0">
        <Link
          className="flex w-fit items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-ring"
          href="/dashboard"
          aria-label="Gera-G Eggs dashboard"
        >
          <BrandLogo compact />
          <span className="grid gap-0.5">
            <span className="text-sm font-bold tracking-wide">Gera-G Eggs</span>
            <span className="text-xs text-muted-foreground">
              Farm administration
            </span>
          </span>
          <NavigationNotice label="Dashboard" />
        </Link>
        <AdministrationMenu>
          <WorkspaceNavigation
            permissions={result.session.permissions}
            isAdmin={result.session.roles.some(({ code }) => code === 'admin')}
          />
          <div className="mt-auto flex flex-wrap items-center justify-between gap-1 border-t pt-3">
            <AdministrationLink
              href="/account"
              label="Account"
              icon={<UserRound />}
            />
            <SignOutButton />
          </div>
        </AdministrationMenu>
      </aside>
      <main
        id="main-content"
        className="mx-auto grid w-full min-w-0 max-w-[1440px] grid-cols-[minmax(0,1fr)] content-start gap-5 p-4 sm:p-7 xl:px-10 xl:py-8"
      >
        <div
          id="admin-navigation-status"
          className="empty:hidden"
          role="status"
          aria-atomic="true"
        />
        {children}
      </main>
    </div>
  );
}
