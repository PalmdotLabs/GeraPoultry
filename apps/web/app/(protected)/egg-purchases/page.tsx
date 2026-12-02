import { EggInventoryWorkspace } from '@/components/admin/egg-inventory-workspace';
export const metadata = { title: 'Egg purchases' };
export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ entry?: string }>;
}) {
  return <EggInventoryWorkspace view="purchases" searchParams={searchParams} />;
}
