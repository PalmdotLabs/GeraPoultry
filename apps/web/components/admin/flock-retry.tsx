'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { CircleAlert, RefreshCw } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

export function FlockRetry({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Alert variant="destructive">
      <CircleAlert aria-hidden="true" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <p className="mb-2">{message}</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => startTransition(() => router.refresh())}
        >
          <RefreshCw aria-hidden="true" />
          {pending ? 'Retrying…' : 'Try again'}
        </Button>
      </AlertDescription>
    </Alert>
  );
}
