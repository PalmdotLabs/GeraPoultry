'use client';

import { LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';

// Let the router own pending, interrupted and completed navigation. Keep its
// feedback in the persistent content panel so the rail stays usable.
export function NavigationNotice({ label }: { label: string }) {
  const { pending } = useLinkStatus();
  if (!pending) return null;

  const target = document.getElementById('admin-navigation-status');
  if (!target) return null;

  return createPortal(
    <span className="pointer-events-none fixed right-4 bottom-4 z-50 flex max-w-[calc(100%-2rem)] items-center gap-2 rounded-lg border bg-card px-4 py-3 text-sm font-medium shadow-md">
      <LoaderCircle
        className="size-4 motion-safe:animate-spin"
        aria-hidden="true"
      />
      Opening {label}…
    </span>,
    target,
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
    <Button
      asChild
      variant="ghost"
      className="h-auto min-h-10 justify-start px-2 text-left whitespace-normal text-muted-foreground aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
    >
      <Link href={href} aria-current={current ? 'page' : undefined}>
        <span
          className="grid size-5 shrink-0 place-items-center"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
          >
            {icon}
          </svg>
        </span>
        {label}
        <NavigationNotice label={label} />
      </Link>
    </Button>
  );
}
