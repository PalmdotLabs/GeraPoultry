import { LegacyWorkspaceLink } from '@/components/admin/legacy-workspace-link';
import { EggInventoryWorkspace } from '@/components/admin/egg-inventory-workspace';
export const metadata = { title: 'Egg stock' };
export default function Page({
  searchParams,
}: {
  searchParams: Promise<{
    entry?: string;
    direction?: string;
    grade?: string;
    location?: string;
  }>;
}) {
  return (
    <>
      <LegacyWorkspaceLink
        destinations={{
          '#move-eggs': '/egg-stock?entry=new',
          '#receive-eggs': '/egg-purchases?entry=new',
          '#egg-purchases': '/egg-purchases',
        }}
      />
      <EggInventoryWorkspace view="stock" searchParams={searchParams} />
    </>
  );
}
