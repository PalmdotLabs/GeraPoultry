'use client';

import { type ReactNode, useId, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  Egg,
  Factory,
  Settings2,
  ShoppingBasket,
  Sprout,
  Wallet,
} from 'lucide-react';
import { usePathname } from 'next/navigation';
import { AdministrationLink } from './administration-link';

type NavLink = { href: string; label: string; icon: ReactNode };
const areaIcons = {
  Farm: Sprout,
  Eggs: Egg,
  'Feed Mill': Factory,
  Purchases: ShoppingBasket,
  Finance: Wallet,
  Reporting: BarChart3,
  Administration: Settings2,
};

type NavGroup = {
  label: keyof typeof areaIcons;
  href?: string;
  links: NavLink[];
};

export function AdministrationNavigation({
  top,
  groups,
}: {
  top: NavLink[];
  groups: NavGroup[];
}) {
  const pathname = usePathname();
  return (
    <nav
      className="grid auto-rows-min gap-1.5 overflow-y-auto p-1 [scrollbar-width:thin]"
      aria-label="Administration"
    >
      {top.map((link) => (
        <AdministrationLink key={link.href} {...link} />
      ))}
      {groups.map((group) => (
        <NavigationGroup key={group.label} group={group} pathname={pathname} />
      ))}
    </nav>
  );
}

function NavigationGroup({
  group,
  pathname,
}: {
  group: NavGroup;
  pathname: string;
}) {
  const [choice, setChoice] = useState<{ pathname: string; open: boolean }>();
  const submenuId = useId();
  const active = group.links.reduce<string | undefined>(
    (match, { href }) =>
      (href === pathname || pathname.startsWith(`${href}/`)) &&
      href.length > (match?.length ?? 0)
        ? href
        : match,
    undefined,
  );
  const overviewActive = group.href === pathname;
  const Icon = areaIcons[group.label];
  const open =
    choice?.pathname === pathname
      ? choice.open
      : Boolean(active) || overviewActive;
  const toggle = () => setChoice({ pathname, open: !open });
  const chevron = (
    <ChevronDown
      className={`size-4 shrink-0 ${open ? 'rotate-180' : ''}`}
      aria-hidden="true"
    />
  );

  return (
    <section className="min-w-0">
      {group.href ? (
        <div className="flex min-w-0 items-center gap-1">
          <div className="min-w-0 flex-1 [&>a]:w-full">
            <AdministrationLink
              href={group.href}
              label={group.label}
              icon={<Icon className="text-[var(--rail-icon)]" />}
              selected={overviewActive}
            />
          </div>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={submenuId}
            aria-label={`${open ? 'Collapse' : 'Expand'} ${group.label} submenu`}
            className="grid size-10 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            onClick={toggle}
          >
            {chevron}
          </button>
        </div>
      ) : (
        <button
          type="button"
          aria-expanded={open}
          className="flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-2 text-left text-sm font-semibold text-muted-foreground hover:bg-accent hover:text-foreground aria-expanded:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          onClick={toggle}
        >
          <span className="flex items-center gap-2.5">
            <Icon
              className="size-[18px] text-[var(--rail-icon)]"
              aria-hidden="true"
            />
            {group.label}
          </span>
          {chevron}
        </button>
      )}
      {open && (
        <div id={submenuId} className="mt-1 ml-4 grid gap-0.5 border-l pl-2">
          {group.links.map((link) => (
            <AdministrationLink
              key={link.href}
              {...link}
              selected={link.href === active}
            />
          ))}
        </div>
      )}
    </section>
  );
}
