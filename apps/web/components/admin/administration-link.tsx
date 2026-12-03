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
  selected,
}: {
  href: string;
  label: string;
  icon: ReactNode;
  selected?: boolean;
}) {
  const pathname = usePathname();
  const current =
    selected ?? (pathname === href || pathname.startsWith(`${href}/`));

  return (
    <Button
      asChild
      variant="ghost"
      className="h-auto min-h-10 justify-start gap-2.5 rounded-lg px-2 text-left whitespace-normal text-muted-foreground aria-[current=page]:bg-[var(--rail-selected)] aria-[current=page]:text-[var(--rail-selected-ink)]"
    >
      <Link href={href} aria-current={current ? 'page' : undefined}>
        <span
          className="grid size-5 shrink-0 place-items-center [&>svg]:size-[17px]"
          aria-hidden="true"
        >
          {icon}
        </span>
        {label}
        <NavigationNotice label={label} />
      </Link>
    </Button>
  );
}
