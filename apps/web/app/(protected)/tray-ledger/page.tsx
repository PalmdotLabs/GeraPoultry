import { EggWorkspace } from '@/components/admin/egg-workspace';
export const metadata = { title: 'Tray ledger' };
export default function Page({
  searchParams,
}: {
  searchParams: Promise<{
    entry?: string;
    sale?: string;
    type?: string;
    customer?: string;
  }>;
}) {
  return <EggWorkspace view="trays" searchParams={searchParams} />;
}
