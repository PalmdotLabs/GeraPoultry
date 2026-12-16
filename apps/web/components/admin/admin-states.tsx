import { CircleAlert, ShieldAlert } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

export function AdminLoadingState({
  title = 'Loading administration data',
  description,
  redirecting = false,
}: {
  title?: string;
  description?: string;
  redirecting?: boolean;
}) {
  return (
    <div
      className="grid gap-3 rounded-xl border bg-card p-5"
      aria-busy="true"
      role="status"
    >
      <p className="text-sm font-medium">
        {redirecting ? 'Redirecting to sign in…' : title}
      </p>
      {description && (
        <p className="text-sm text-muted-foreground">{description}</p>
      )}
      <Skeleton className="h-5 w-2/3" />
      <Skeleton className="h-5 w-full" />
    </div>
  );
}

export function AdminErrorState({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry: () => void;
}) {
  return (
    <Alert
      variant="destructive"
      className="border-destructive/35 bg-[var(--danger-wash)]"
    >
      <CircleAlert aria-hidden="true" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <p>{message}</p>
        <Button
          variant="outline"
          className="mt-2"
          type="button"
          onClick={onRetry}
        >
          Try again
        </Button>
      </AlertDescription>
    </Alert>
  );
}

export function AdminForbiddenState({ permission }: { permission?: string }) {
  return (
    <Alert>
      <ShieldAlert aria-hidden="true" />
      <AlertTitle>Access restricted</AlertTitle>
      <AlertDescription>
        {permission
          ? `This page requires the ${permission} permission.`
          : 'Your account does not have permission to view this page.'}{' '}
        Contact your workspace administrator if you need access.
      </AlertDescription>
    </Alert>
  );
}
