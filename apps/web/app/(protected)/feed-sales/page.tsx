import { FeedDistributionWorkspace } from '@/components/admin/feed-distribution-workspace';
export const metadata = { title: 'Feed sales' };
export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ entry?: string; record?: string | string[] }>;
}) {
  return <FeedDistributionWorkspace view="sales" searchParams={searchParams} />;
}
