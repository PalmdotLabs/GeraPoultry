import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { NavigationNotice } from './administration-link';
import { EmptyRecords } from './empty-records';

export function WorkspaceAction({
  href,
  children,
  primary = false,
}: {
  href: string;
  children: React.ReactNode;
  primary?: boolean;
}) {
  return (
    <Button asChild variant={primary ? 'default' : 'outline'}>
      <Link href={href}>
        {children}
        {typeof children === 'string' && <NavigationNotice label={children} />}
      </Link>
    </Button>
  );
}

export function SetupRequired({
  children,
  canManage,
  links,
}: {
  children: React.ReactNode;
  canManage: boolean;
  links: readonly { href: string; label: string }[];
}) {
  return (
    <EmptyRecords className="items-start border-solid text-left">
      <p>{children}</p>
      {canManage ? (
        <div className="flex flex-wrap gap-2">
          {links.map(({ href, label }) => (
            <WorkspaceAction key={href} href={href}>
              {label}
            </WorkspaceAction>
          ))}
        </div>
      ) : (
        <p>Ask your workspace administrator to complete setup.</p>
      )}
    </EmptyRecords>
  );
}
