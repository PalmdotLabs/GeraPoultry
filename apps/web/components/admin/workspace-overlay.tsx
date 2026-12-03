'use client';

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { PortalContainer } from '@/components/ui/portal-container';
import { cn } from '@/lib/utils';

type OverlayForm = {
  pending: (pending: boolean) => void;
  saved: (message: string) => void;
  cancel: () => void;
};

const subscribe = () => () => {};
const browserReady = () => true;
const serverReady = () => false;

function matchesEntry(query: Pick<URLSearchParams, 'get'>, href: string) {
  const entry = new URLSearchParams(href.split('?')[1]);
  if (entry.has('ingredient') && query.get('entry') === 'new') return false;
  return [...entry].every(([key, value]) => query.get(key) === value);
}

const OverlayFormContext = createContext<OverlayForm | null>(null);

export function useOverlayForm() {
  return useContext(OverlayFormContext);
}

export function WorkspaceOverlay({
  title,
  trigger,
  primary,
  entryHref,
  closeHref,
  focusId,
  fallbackFocusId,
  active,
  panel,
  children,
}: {
  title: string;
  trigger?: ReactNode;
  primary?: boolean;
  entryHref?: string;
  closeHref?: string;
  focusId?: string;
  fallbackFocusId?: string;
  active?: boolean;
  panel?: boolean;
  children: ReactNode;
}) {
  const hydrated = useSyncExternalStore(subscribe, browserReady, serverReady);
  const router = useRouter();
  const query = useSearchParams();
  const titleId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const dirty = useRef(false);
  const pending = useRef(false);
  const [localOpen, setLocalOpen] = useState(false);
  const [message, setMessage] = useState('');
  const open =
    active ??
    (entryHref
      ? matchesEntry(query, entryHref)
      : trigger === undefined || localOpen);

  function show() {
    setMessage('');
    if (entryHref)
      window.history.pushState({ workspaceOverlay: titleId }, '', entryHref);
    else setLocalOpen(true);
  }

  function dismiss() {
    if (entryHref && closeHref) {
      if (window.history.state?.workspaceOverlay === titleId) router.back();
      else window.history.replaceState(null, '', closeHref);
    } else if (closeHref) {
      router.replace(closeHref, { scroll: false });
    } else {
      setLocalOpen(false);
    }
  }

  function allowDismiss() {
    return (
      !pending.current &&
      (!dirty.current || window.confirm('Discard your unsaved changes?'))
    );
  }

  function cancel() {
    if (allowDismiss()) {
      dirty.current = false;
      dismiss();
    }
  }

  useEffect(() => {
    if (!open || !entryHref) return;
    function restoreIfNeeded() {
      if (
        entryHref &&
        matchesEntry(new URLSearchParams(window.location.search), entryHref)
      )
        return;
      if (
        pending.current ||
        (dirty.current && !window.confirm('Discard your unsaved changes?'))
      ) {
        window.history.pushState({ workspaceOverlay: titleId }, '', entryHref);
      }
    }
    window.addEventListener('popstate', restoreIfNeeded);
    return () => window.removeEventListener('popstate', restoreIfNeeded);
  }, [entryHref, open, titleId]);

  return (
    <>
      {trigger !== undefined && (
        <Button
          ref={button}
          aria-haspopup="dialog"
          type="button"
          variant={primary ? 'default' : 'outline'}
          onClick={show}
        >
          {trigger}
        </Button>
      )}
      <span
        className={message ? 'block text-sm text-[var(--success)]' : 'sr-only'}
        role="status"
      >
        {message}
      </span>
      {hydrated && open && (
        <OverlayDialog
          title={title}
          titleId={titleId}
          panel={panel}
          onDirty={() => {
            dirty.current = true;
          }}
          onCancel={cancel}
          restoreFocus={() => {
            pending.current = false;
            dirty.current = false;
            const target =
              button.current ??
              (focusId ? document.getElementById(focusId) : null) ??
              (fallbackFocusId
                ? document.getElementById(fallbackFocusId)
                : null);
            if (target?.isConnected) target.focus({ preventScroll: true });
          }}
          form={{
            cancel,
            pending(value) {
              pending.current = value;
            },
            saved(text) {
              pending.current = false;
              dirty.current = false;
              setMessage(text);
              dismiss();
            },
          }}
        >
          {children}
        </OverlayDialog>
      )}
    </>
  );
}

function OverlayDialog({
  title,
  titleId,
  panel,
  onDirty,
  onCancel,
  restoreFocus,
  form,
  children,
}: {
  title: string;
  titleId: string;
  panel?: boolean;
  onDirty: () => void;
  onCancel: () => void;
  restoreFocus: () => void;
  form: OverlayForm;
  children: ReactNode;
}) {
  const [portal, setPortal] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!portal) return;
    const dialog = portal.closest('dialog');
    if (!dialog) return;
    dialog.showModal();
    const input = dialog.querySelector<HTMLElement>('[data-initial-focus]');
    input?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      restoreFocus();
    };
    // The dialog stays open across form updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portal]);

  return createPortal(
    <dialog
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onCancel();
      }}
      onChange={(event) => {
        event.stopPropagation();
        onDirty();
      }}
      onSubmit={(event) => event.stopPropagation()}
      className={cn(
        'fixed max-h-none max-w-none overflow-visible border border-border bg-card p-0 text-card-foreground shadow-xl backdrop:bg-black/50',
        panel
          ? 'inset-y-0 right-0 left-auto m-0 h-dvh w-full sm:max-w-lg sm:rounded-l-xl'
          : 'inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-xl',
      )}
    >
      <div
        className={cn(
          'grid max-h-[calc(100dvh-2rem)] gap-5 overflow-y-auto p-5 sm:p-6',
          panel && 'max-h-dvh',
        )}
      >
        <h2 id={titleId} className="text-xl font-semibold">
          {title}
        </h2>
        <OverlayFormContext.Provider value={form}>
          <PortalContainer.Provider value={portal}>
            {children}
          </PortalContainer.Provider>
        </OverlayFormContext.Provider>
        <div className="flex justify-end in-[dialog:has(.operation-form)]:hidden">
          <Button variant="outline" type="button" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </div>
      <div ref={setPortal} />
    </dialog>,
    document.body,
  );
}
