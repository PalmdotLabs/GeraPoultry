import { LegacyWorkspaceLink } from '@/components/admin/legacy-workspace-link';
import { FeedDistributionWorkspace } from '@/components/admin/feed-distribution-workspace';
export const metadata = { title: 'Feed distribution' };
export default function Page({
  searchParams,
}: {
  searchParams: Promise<{
    entry?: string;
    direction?: string;
    formula?: string;
    shed?: string;
    record?: string | string[];
  }>;
}) {
  return (
    <>
      <LegacyWorkspaceLink
        destinations={{
          '#feed-transfer': '/feed-distribution?entry=new',
          '#new-feed-sale': '/feed-sales?entry=new',
          '#feed-sales': '/feed-sales',
          '#feed-payments': '/receivables?type=feed',
          '#customer-setup': '/settings/customers',
        }}
      />
      <FeedDistributionWorkspace view="movements" searchParams={searchParams} />
    </>
  );
}
