import type { ComponentProps } from 'react';
import { CircleAlert, CircleCheck } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { cn } from '@/lib/utils';

export function FormFeedback({
  children,
  tone = 'info',
  className,
  ...props
}: ComponentProps<'div'> & { tone?: 'error' | 'success' | 'info' }) {
  return (
    <Alert
      variant={tone === 'error' ? 'destructive' : 'default'}
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        tone === 'error' && 'border-destructive/35 bg-[var(--danger-wash)]',
        tone === 'success' &&
          'border-primary/35 bg-muted/45 [&_[data-slot=alert-description]]:text-[var(--success)]',
        className,
      )}
      {...props}
    >
      {tone === 'error' && <CircleAlert aria-hidden="true" />}
      {tone === 'success' && <CircleCheck aria-hidden="true" />}
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}
