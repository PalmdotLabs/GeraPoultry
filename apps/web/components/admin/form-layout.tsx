import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

const fieldClass =
  'grid min-w-0 content-start gap-2 text-sm leading-none font-medium [&_[data-slot=native-select-wrapper]]:w-full';

export function FormField({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn(fieldClass, className)} {...props} />;
}

export function FormFieldLabel({
  className,
  ...props
}: ComponentProps<'label'>) {
  return (
    <label
      className={cn(fieldClass, 'has-disabled:opacity-65', className)}
      {...props}
    />
  );
}

export function FormFields({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] items-start gap-4',
        className,
      )}
      {...props}
    />
  );
}

export function FormSection({
  className,
  ...props
}: ComponentProps<'fieldset'>) {
  return (
    <fieldset
      className={cn(
        'm-0 grid min-w-0 gap-4 p-0 [&>legend]:mb-2 [&>legend]:text-sm [&>legend]:font-semibold',
        className,
      )}
      {...props}
    />
  );
}
