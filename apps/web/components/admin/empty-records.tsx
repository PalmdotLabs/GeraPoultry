import type { ComponentProps } from 'react';
import { Empty, EmptyContent } from '@/components/ui/empty';
import { cn } from '@/lib/utils';

export function EmptyRecords({ children, className, ...props }: ComponentProps<'div'>) {
  return (
    <Empty className={cn('border bg-muted/25 p-4 sm:p-6', className)} {...props}>
      <EmptyContent className="max-w-lg text-muted-foreground">{children}</EmptyContent>
    </Empty>
  );
}
