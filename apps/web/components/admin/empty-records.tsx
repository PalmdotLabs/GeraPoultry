import type { ComponentProps } from 'react';
import { Empty, EmptyContent } from '@/components/ui/empty';
import { Inbox } from 'lucide-react';
import { cn } from '@/lib/utils';

export function EmptyRecords({
  children,
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <Empty
      className={cn(
        'empty-records flex-row justify-start gap-3 border-0 p-3 text-left sm:p-4 md:p-4',
        className,
      )}
      {...props}
    >
      <span className="area-icon size-9" aria-hidden="true">
        <Inbox className="size-4" />
      </span>
      <EmptyContent className="max-w-none items-start gap-2 text-left text-wrap text-muted-foreground">
        {children}
      </EmptyContent>
    </Empty>
  );
}
