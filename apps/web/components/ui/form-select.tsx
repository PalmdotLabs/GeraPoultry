'use client';

import { useRef, useState, type ComponentProps, type ReactNode } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

type FormSelectProps = Pick<
  ComponentProps<typeof Select>,
  'name' | 'value' | 'defaultValue' | 'onValueChange' | 'required' | 'disabled'
> &
  Pick<
    ComponentProps<typeof SelectTrigger>,
    'id' | 'className' | 'size' | 'aria-label'
  > & {
    children: ReactNode;
    placeholder?: ReactNode;
    allowEmpty?: boolean;
  };

export function FormSelect({
  id,
  className,
  size,
  'aria-label': ariaLabel,
  children,
  placeholder,
  allowEmpty = false,
  onValueChange,
  ...props
}: FormSelectProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [invalid, setInvalid] = useState(false);

  return (
    <div
      className="min-w-0"
      onInvalid={(event) => {
        if (!event.defaultPrevented) trigger.current?.focus();
        event.preventDefault();
        setInvalid(true);
      }}
    >
      <Select
        {...props}
        onValueChange={(value) => {
          setInvalid(false);
          onValueChange?.(value);
        }}
      >
        <SelectTrigger
          ref={trigger}
          id={id}
          size={size}
          className={className}
          aria-label={ariaLabel}
          aria-invalid={invalid || undefined}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent position="popper" align="start">
          {placeholder && !props.required && allowEmpty && (
            <SelectItem value="">{placeholder}</SelectItem>
          )}
          {children}
        </SelectContent>
      </Select>
      {invalid && (
        <p className="mt-2 text-sm text-destructive" role="alert">
          Choose an option.
        </p>
      )}
    </div>
  );
}
