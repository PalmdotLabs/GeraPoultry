'use client';

import type { ReactNode } from 'react';
import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';

function NavigationIcon({ children }: { children: ReactNode }) {
  const { pending } = useLinkStatus();

  return (
    <span className="nav-icon" aria-hidden="true">
      {pending ? <span className="loading-indicator" /> : children}
    </span>
  );
}

export function AdministrationLink({
  href,
  label,
  icon,
}: {
  href: string;
  label: string;
  icon: ReactNode;
}) {
  const pathname = usePathname();
  const current = pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link href={href} aria-current={current ? 'page' : undefined}>
      <NavigationIcon>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
        >
          {icon}
        </svg>
      </NavigationIcon>
      {label}
    </Link>
  );
}
