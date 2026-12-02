import Link from 'next/link';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@/components/ui/empty';
import { Button } from '@/components/ui/button';

export default function RecordNotFound() {
  return (
    <Empty className="border bg-card">
      <EmptyHeader>
        <EmptyTitle>Record not found</EmptyTitle>
        <EmptyDescription>
          Check the address or return to the dashboard.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild variant="outline">
          <Link href="/dashboard">Dashboard</Link>
        </Button>
      </EmptyContent>
    </Empty>
  );
}
