'use client';

import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';

const actionClass =
  'flex min-h-9 items-center rounded-md px-3 py-2 text-sm outline-none wrap-anywhere hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring';

export function FlockActions({
  flockId,
  batchCode,
  canReadHenDay,
  canRecordMortality,
  canRecordMovement,
  canRecordStage,
  canRecordVaccination,
}: {
  flockId: string;
  batchCode: string;
  canReadHenDay: boolean;
  canRecordMortality: boolean;
  canRecordMovement: boolean;
  canRecordStage: boolean;
  canRecordVaccination: boolean;
}) {
  const root = `/flocks/${flockId}`;
  const records = [
    { href: `${root}/mortality`, label: 'Counts and mortality' },
    { href: `${root}/movements`, label: 'Shed transfers' },
    { href: `${root}/health#flock-stage-history`, label: 'Stage history' },
    { href: `${root}/health#flock-vaccinations`, label: 'Vaccinations' },
    ...(canReadHenDay
      ? [{ href: `${root}/hen-day`, label: 'Hen-day production' }]
      : []),
  ];
  const shortcuts = [
    ...(canRecordMortality
      ? [
          {
            href: `${root}/mortality#mortality-form-heading`,
            label: 'Record mortality',
          },
        ]
      : []),
    ...(canRecordMovement
      ? [
          {
            href: `${root}/movements#move-birds-heading`,
            label: 'Transfer birds',
          },
        ]
      : []),
    ...(canRecordStage
      ? [
          {
            href: `${root}/mortality#flock-current-stage`,
            label: 'Change stage',
          },
        ]
      : []),
    ...(canRecordVaccination
      ? [
          {
            href: `${root}/health#record-vaccination`,
            label: 'Record vaccination',
          },
        ]
      : []),
  ];

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={`Actions for ${batchCode}`}
        >
          Actions <ChevronDown aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-64 p-1.5"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          if (event.currentTarget instanceof HTMLElement) {
            event.currentTarget.querySelector('a')?.focus();
          }
        }}
      >
        <nav aria-label={`Flock actions for ${batchCode}`}>
          <p className="px-3 pt-1.5 pb-1 text-xs font-medium text-muted-foreground">
            Records
          </p>
          <div className="grid gap-0.5">
            {records.map(({ href, label }) => (
              <Link key={label} href={href} className={actionClass}>
                {label}
              </Link>
            ))}
          </div>
          {shortcuts.length > 0 && (
            <div className="mt-1 grid gap-0.5 border-t pt-1">
              <p className="px-3 pt-1.5 pb-1 text-xs font-medium text-muted-foreground">
                Record
              </p>
              {shortcuts.map(({ href, label }) => (
                <Link key={label} href={href} className={actionClass}>
                  {label}
                </Link>
              ))}
            </div>
          )}
        </nav>
      </PopoverContent>
    </Popover>
  );
}
