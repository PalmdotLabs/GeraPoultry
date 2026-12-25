'use client';

import {
  Children,
  isValidElement,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Input } from './input';
import { Popover, PopoverContent, PopoverTrigger } from './popover';

const optionPageSize = 50;

type Props = {
  children: ReactNode;
  placeholder?: ReactNode;
  allowEmpty?: boolean;
  id?: string;
  name?: string;
  className?: string;
  size?: 'sm' | 'default';
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  'aria-label'?: string;
};

function text(node: ReactNode): string {
  return Children.toArray(node)
    .map((child) =>
      isValidElement<{ children?: ReactNode }>(child)
        ? text(child.props.children)
        : String(child),
    )
    .join('');
}

export function FormSelect({
  children,
  placeholder,
  allowEmpty,
  id,
  name,
  className,
  size,
  value,
  defaultValue,
  onValueChange,
  required,
  disabled,
  'aria-label': label,
}: Props) {
  const options = useMemo(() => {
    const options = Children.toArray(children).flatMap((child) => {
      if (
        !isValidElement<{
          value?: string;
          disabled?: boolean;
          children: ReactNode;
        }>(child)
      )
        return [];
      const title = text(child.props.children);
      return [
        {
          value: child.props.value ?? title,
          title,
          disabled: child.props.disabled,
        },
      ];
    });
    if (allowEmpty && placeholder && !required)
      options.unshift({ value: '', title: text(placeholder), disabled: false });
    return options;
  }, [allowEmpty, children, placeholder, required]);
  const [local, setLocal] = useState(defaultValue ?? '');
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [index, setIndex] = useState(0);
  const [visibleCount, setVisibleCount] = useState(optionPageSize);
  const trigger = useRef<HTMLButtonElement>(null);
  const native = useRef<HTMLSelectElement>(null);
  const list = useId();
  const selected = options.find((o) => o.value === (value ?? local));
  // Closed pickers should not build a second, interactive copy of the list.
  const term = search.trim().toLowerCase();
  const matches = useMemo(
    () =>
      !open
        ? []
        : !term
          ? options
          : options.filter((o) => o.title.toLowerCase().includes(term)),
    [open, options, term],
  );
  const enabled = useMemo(() => matches.filter((o) => !o.disabled), [matches]);
  const nativeOptions = useMemo(
    () =>
      options.map((o) => (
        <option key={o.value} value={o.value} disabled={o.disabled}>
          {o.title}
        </option>
      )),
    [options],
  );
  const active = enabled[index] ?? enabled[0];
  function choose(next: string) {
    if (!native.current || native.current.matches(':disabled')) return;
    if (selected?.value === next) {
      setOpen(false);
      return;
    }
    native.current.value = next;
    native.current.dispatchEvent(new Event('change', { bubbles: true }));
    setOpen(false);
  }
  return (
    <div className="min-w-0">
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          setSearch('');
          setIndex(0);
          setVisibleCount(optionPageSize);
        }}
      >
        <PopoverTrigger
          ref={trigger}
          id={id}
          type="button"
          disabled={disabled}
          data-slot="select-trigger"
          aria-label={label}
          aria-invalid={invalid || undefined}
          className={cn(
            'flex w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 text-left text-sm shadow-xs disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-ring',
            size === 'sm' ? 'h-8' : 'h-9',
            !selected && 'text-muted-foreground',
            className,
          )}
        >
          <span className="truncate">
            {selected?.title ?? placeholder ?? 'Choose an option'}
          </span>
          <ChevronDown className="size-4 shrink-0 opacity-60" />
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="flex max-h-[var(--radix-popover-content-available-height)] w-[max(14rem,var(--radix-popover-trigger-width))] max-w-[calc(100vw-2rem)] flex-col gap-1 p-1"
        >
          <Input
            aria-label={'Search ' + (label ?? name ?? 'options')}
            placeholder="Search…"
            role="combobox"
            aria-expanded="true"
            aria-controls={list}
            aria-autocomplete="list"
            aria-activedescendant={
              active ? list + matches.indexOf(active) : undefined
            }
            value={search}
            onChange={(e) => {
              e.stopPropagation();
              setSearch(e.target.value);
              setIndex(0);
              setVisibleCount(optionPageSize);
              document.getElementById(list)?.scrollTo(0, 0);
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === 'Enter') {
                e.preventDefault();
                if (active) choose(active.value);
              }
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                if (!enabled.length) return;
                const next =
                  (index + (e.key === 'ArrowDown' ? 1 : -1) + enabled.length) %
                  enabled.length;
                setIndex(next);
                const target = matches.indexOf(enabled[next]);
                setVisibleCount((n) => Math.max(n, target + 1));
                requestAnimationFrame(() => {
                  document
                    .getElementById(list + target)
                    ?.scrollIntoView({ block: 'nearest' });
                });
              }
            }}
          />
          <div
            id={list}
            role="listbox"
            onScroll={({ currentTarget: box }) => {
              if (
                box.scrollTop + box.clientHeight >= box.scrollHeight - 100 &&
                visibleCount < matches.length
              )
                setVisibleCount((n) => n + optionPageSize);
            }}
            className="max-h-64 overflow-y-auto overscroll-contain"
          >
            {matches
              .slice(0, Math.max(visibleCount, matches.indexOf(active) + 1))
              .map((o, i) => (
                <button
                  key={o.value}
                  type="button"
                  tabIndex={-1}
                  id={list + i}
                  role="option"
                  aria-posinset={i + 1}
                  aria-setsize={matches.length}
                  data-slot="select-item"
                  aria-selected={o === selected}
                  disabled={o.disabled}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-sm px-2 py-2 text-left text-sm wrap-anywhere disabled:opacity-50 hover:bg-accent',
                    active === o && 'bg-accent',
                  )}
                  onClick={() => choose(o.value)}
                >
                  {o.title}
                  {selected === o && <Check className="size-4 shrink-0" />}
                </button>
              ))}
          </div>
          {!matches.length && (
            <p role="status" className="p-2 text-sm text-muted-foreground">
              No matches found.
            </p>
          )}
        </PopoverContent>
      </Popover>
      <select
        ref={native}
        aria-hidden="true"
        tabIndex={-1}
        className="sr-only"
        name={name}
        disabled={disabled}
        required={required}
        value={selected?.value ?? ''}
        onInvalid={(e) => {
          e.preventDefault();
          setInvalid(true);
          trigger.current?.focus();
        }}
        onChange={(e) => {
          setInvalid(false);
          setLocal(e.target.value);
          onValueChange?.(e.target.value);
        }}
      >
        {!options.some((o) => o.value === '') && <option value="" />}
        {nativeOptions}
      </select>
      {invalid && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          Choose an option.
        </p>
      )}
    </div>
  );
}
