import type { ComponentProps } from 'react';
import { Empty, EmptyContent } from '@/components/ui/empty';
import { cn } from '@/lib/utils';

export function EmptyRecords({
  children,
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <Empty
      className={cn(
        'items-start border-solid border bg-muted/25 p-3 text-left sm:p-4 md:p-4',
        className,
      )}
      {...props}
    >
      <EmptyContent className="max-w-none items-start gap-2 text-left text-wrap text-muted-foreground">
        {children}
      </EmptyContent>
    </Empty>
  );
}
