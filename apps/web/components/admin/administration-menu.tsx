'use client';

import { Menu, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';

export function AdministrationMenu({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const open = openPath === path;

  return (
    <>
      <Button
        className="absolute top-4 right-4 h-10 rounded-lg border border-[var(--line)] bg-[var(--sage)] text-foreground lg:hidden"
        type="button"
        variant="ghost"
        aria-expanded={open}
        aria-controls="administration-menu"
        onClick={() => setOpenPath(open ? null : path)}
      >
        {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        Menu
      </Button>
      <div
        id="administration-menu"
        className={`${open ? 'flex' : 'hidden'} min-h-0 flex-1 flex-col gap-4 lg:flex`}
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest('a'))
            setOpenPath(null);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && open) {
            const trigger = event.currentTarget.previousElementSibling;
            if (trigger instanceof HTMLElement) trigger.focus();
            setOpenPath(null);
          }
        }}
      >
        {children}
      </div>
    </>
  );
}
