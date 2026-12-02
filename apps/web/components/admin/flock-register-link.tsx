'use client';

import Link, { useLinkStatus } from 'next/link';
import { LoaderCircle, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';

function RegisterLinkLabel() {
  const { pending } = useLinkStatus();
  return (
    <>
      {pending ? (
        <LoaderCircle className="motion-safe:animate-spin" aria-hidden="true" />
      ) : (
        <Plus aria-hidden="true" />
      )}
      <span role="status">{pending ? 'Opening form…' : 'Register flock'}</span>
    </>
  );
}

export function RegisterFlockLink() {
  return (
    <Button asChild size="lg">
      <Link href="/flocks/new" aria-label="Register flock">
        <RegisterLinkLabel />
      </Link>
    </Button>
  );
}
