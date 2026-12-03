import type { ComponentProps } from 'react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export function AdminPanel({ className, ...props }: ComponentProps<'section'>) {
  return (
    <Card
      asChild
      className={cn(
        'workspace-panel min-w-0 scroll-mt-4 gap-4 p-4 sm:p-6',
        className,
      )}
    >
      <section {...props} />
    </Card>
  );
}
