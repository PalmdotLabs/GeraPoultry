'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export function LegacyWorkspaceLink({
  destinations,
}: {
  destinations: Record<string, string>;
}) {
  const router = useRouter();
  useEffect(() => {
    const hash = window.location.hash;
    if (Object.hasOwn(destinations, hash)) router.replace(destinations[hash]!);
  }, [destinations, router]);
  return null;
}
