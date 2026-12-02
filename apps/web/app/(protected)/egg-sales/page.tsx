import { LegacyWorkspaceLink } from '@/components/admin/legacy-workspace-link';
import { EggWorkspace } from '@/components/admin/egg-workspace';
export const metadata = { title: 'Egg sales' };
export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ entry?: string; sale?: string; type?: string }>;
}) {
  return (
    <>
      <LegacyWorkspaceLink
        destinations={{
          '#record-sale': '/egg-sales?entry=new',
          '#record-payment': '/receivables?entry=new',
          '#customer-receivables': '/receivables',
          '#plastic-trays': '/tray-ledger',
          '#paper-trays': '/tray-ledger#paper-trays',
          '#customer-setup': '/settings/customers',
        }}
      />
      <EggWorkspace view="sales" searchParams={searchParams} />
    </>
  );
}
