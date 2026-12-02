'use client';

import { type ReactNode, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { AdministrationLink } from './administration-link';

type NavLink = { href: string; label: string; icon: ReactNode };
type NavGroup = { label: string; links: NavLink[] };

export function AdministrationNavigation({
  top,
  groups,
}: {
  top: NavLink[];
  groups: NavGroup[];
}) {
  const pathname = usePathname();
  return (
    <nav className="grid gap-1 overflow-y-auto p-1" aria-label="Administration">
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
  const active = group.links.reduce<string | undefined>(
    (match, { href }) =>
      (href === pathname || pathname.startsWith(`${href}/`)) &&
      href.length > (match?.length ?? 0)
        ? href
        : match,
    undefined,
  );
  const open = choice?.pathname === pathname ? choice.open : Boolean(active);

  return (
    <section className="min-w-0">
      <button
        type="button"
        aria-expanded={open}
        className="flex min-h-10 w-full items-center justify-between gap-2 rounded-md px-2 text-left text-sm font-semibold hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
        onClick={() => setChoice({ pathname, open: !open })}
      >
        {group.label}
        <ChevronDown
          className={`size-4 shrink-0 ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div className="ml-2 grid gap-1 border-l pl-2">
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
