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
      <Button variant="outline" type="submit">
        Sign out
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

const navigation = [
  {
    href: '/dashboard',
    label: 'Dashboard',
    icon: (
      <path d="m4 10 8-6 8 6v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z" />
    ),
  },
  {
    href: '/reports',
    label: 'Reports',
    permissions: reportPermissions,
    icon: <path d="M4 18h16M7 15V9m5 6V5m5 10v-4" />,
  },
  {
    href: '/flocks',
    label: 'Flocks',
    permissions: ['flocks.read', 'flocks.create'],
    icon: <path d="M4 7h16M4 12h16M4 17h16M8 5v14m8-14v14" />,
  },
  {
    href: '/egg-collections',
    label: 'Egg collection',
    permissions: ['eggs.collection.read', 'eggs.collection.create'],
    icon: <path d="M18 14a6 6 0 0 1-12 0C6 10 9 4 12 4s6 6 6 10Z" />,
  },
  {
    href: '/egg-stock',
    label: 'Egg stock',
    permissions: [
      'eggs.stock.read',
      'eggs.stock.move',
      'purchases.read',
      'purchases.create',
    ],
    icon: <path d="M4 11h16v8H4zM8 11V8m4 3V7m4 4V8" />,
  },
  {
    href: '/egg-sales',
    label: 'Egg sales',
    permissions: [
      'eggs.sales.create',
      'eggs.sales.read',
      'receivables.read',
      'payments.create',
      'trays.read',
      'trays.create',
      'purchases.read',
      'purchases.create',
    ],
    icon: <path d="M4 7h16l-2 10H6L4 7zm4 4h8m-6 3h4" />,
  },
  {
    href: '/ingredient-purchases',
    label: 'Ingredient purchases',
    permissions: ['purchases.read', 'purchases.create'],
    icon: <path d="M4 7h16v13H4zM4 7l3-3h10l3 3M9 12h6" />,
  },
  {
    href: '/other-purchases',
    label: 'Medicine and chick purchases',
    permissions: ['purchases.read', 'purchases.create'],
    icon: <path d="M5 3h14v17H5zM8 7h8M8 11h8M8 15h5" />,
  },
  {
    href: '/feed-formulas',
    label: 'Feed formulas',
    permissions: ['feed.formulas.read', 'feed.formulas.manage'],
    icon: <path d="M4 6h16v12H4zM7 10h10m-10 4h7" />,
  },
  {
    href: '/feed-production',
    label: 'Feed production',
    permissions: ['feed.production.read', 'feed.production.create'],
    icon: <path d="M4 18h16M6 18v-8l4 2v-4l4 3V6h4v12" />,
  },
  {
    href: '/feed-distribution',
    label: 'Feed distribution',
    permissions: [
      'feed.distribution.create',
      'feed.distribution.read',
      'feed.sales.create',
      'feed.sales.read',
      'payments.create',
      'receivables.read',
    ],
    icon: <path d="M3 12h17m-5-5 5 5-5 5M3 6h5m-5 12h5" />,
  },
  {
    href: '/expenses',
    label: 'Expenses',
    permissions: ['expenses.read', 'expenses.create'],
    icon: <path d="M5 4h14v16H5zM8 8h8M8 12h8m-8 4h4" />,
  },
  {
    href: '/farm-setup',
    label: 'Farm setup',
    permission: 'farm.setup.read',
    icon: <path d="M3 10l9-6 9 6M5 9v11h14V9M9 20v-7h6v7" />,
  },
  {
    href: '/users',
    label: 'Users',
    permission: 'users.read',
    icon: (
      <>
        <path d="M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M19 8v6m3-3h-6" />
      </>
    ),
  },
  {
    href: '/roles',
    label: 'Roles',
    permission: 'roles.read',
    icon: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0M8 8V5m8 3V5" />
      </>
    ),
  },
  {
    href: '/audit-events',
    label: 'Audit history',
    permission: 'audit.read',
    icon: (
      <>
        <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
        <path d="M3 3v5h5m4-1v5l3 2" />
      </>
    ),
  },
];

const navigationGroups = [
  { label: 'Overview', links: ['/dashboard', '/reports'] },
  {
    label: 'Farm',
    links: ['/flocks', '/egg-collections', '/egg-stock', '/egg-sales'],
  },
  {
    label: 'Feed and spending',
    links: [
      '/feed-formulas',
      '/feed-production',
      '/feed-distribution',
      '/ingredient-purchases',
      '/other-purchases',
      '/expenses',
    ],
  },
  {
    label: 'Administration',
    links: ['/farm-setup', '/users', '/roles', '/audit-events'],
  },
];

function AdministrationNavigation({ permissions }: { permissions: string[] }) {
  return (
    <nav className="grid gap-4 overflow-y-auto p-1" aria-label="Administration">
      {navigationGroups.map(({ label, links }) => {
        const visible = links.flatMap((href) => {
          const item = navigation.find((entry) => entry.href === href);
          if (!item) return [];
          const required =
            item.permissions ?? (item.permission ? [item.permission] : []);
          return required.length === 0 ||
            required.some((code) => permissions.includes(code))
            ? [item]
            : [];
        });
        if (!visible.length) return null;
        return (
          <div key={label} className="grid gap-1">
            <p className="px-2 text-xs font-semibold text-muted-foreground">
              {label}
            </p>
            {visible.map((item) => (
              <AdministrationLink
                key={item.href}
                href={item.href}
                label={item.label}
                icon={item.icon}
              />
            ))}
          </div>
        );
      })}
    </nav>
  );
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
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <a
        href="#main-content"
        className="sr-only z-50 rounded-md bg-card p-3 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <aside className="relative flex flex-col gap-4 border-b bg-card p-4 lg:sticky lg:top-0 lg:h-dvh lg:border-r lg:border-b-0">
        <Link
          className="w-fit rounded-lg focus-visible:outline-2 focus-visible:outline-ring"
          href="/dashboard"
          aria-label="Gera-G Eggs dashboard"
        >
          <BrandLogo />
          <NavigationNotice label="Dashboard" />
        </Link>
        <AdministrationMenu>
          <AdministrationNavigation permissions={result.session.permissions} />
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-3">
            <AdministrationLink
              href="/account"
              label="Account"
              icon={
                <>
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 21a8 8 0 0 1 16 0" />
                </>
              }
            />
            <SignOutButton />
          </div>
        </AdministrationMenu>
      </aside>
      <main
        id="main-content"
        className="mx-auto grid w-full min-w-0 max-w-[1310px] grid-cols-[minmax(0,1fr)] content-start gap-4 p-4 sm:p-6 xl:p-10"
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
