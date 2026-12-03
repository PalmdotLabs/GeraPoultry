import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function FlockPageHeading({ register }: { register?: boolean }) {
  return (
    <header className="workspace-heading mb-2">
      {register && (
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-3">
          <Link href="/flocks">
            <ArrowLeft aria-hidden="true" /> Flocks
          </Link>
        </Button>
      )}
      <h1 className="m-0">{register ? 'Register flock' : 'Flocks'}</h1>
      <p className="mt-2 mb-0 text-sm text-muted-foreground">
        {register
          ? 'Record an arrival and assign its birds to sheds.'
          : 'Review arrivals, initial shed placements, and live counts.'}
      </p>
    </header>
  );
}

export function FlockLoading({ label }: { label: string }) {
  return (
    <Card role="status">
      <CardContent className="grid gap-4">
        <span className="text-sm text-muted-foreground">{label}…</span>
        <Skeleton className="h-5 w-1/3" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </CardContent>
    </Card>
  );
}
