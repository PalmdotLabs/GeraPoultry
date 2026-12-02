import { PurchaseWorkspace } from '@/components/admin/purchase-workspace';
export const metadata = { title: 'Chick purchases' };
export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ entry?: string }>;
}) {
  return <PurchaseWorkspace kind="chick" searchParams={searchParams} />;
}
