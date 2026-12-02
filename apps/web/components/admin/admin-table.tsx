import type { ComponentProps } from 'react';
import { Table } from '@/components/ui/table';
import { cn } from '@/lib/utils';

export function AdminTable({ className, ...props }: ComponentProps<'table'>) {
  return (
    <Table
      scrollLabel="Scrollable records"
      className={cn(
        'bg-card has-[thead_tr>*:nth-child(5)]:min-w-[42rem] [&_thead]:bg-muted/50 [&_th]:px-3 [&_th]:whitespace-normal [&_td]:max-w-72 [&_td]:px-3 [&_td]:whitespace-normal [&_td]:wrap-anywhere',
        className,
      )}
      {...props}
    />
  );
}
