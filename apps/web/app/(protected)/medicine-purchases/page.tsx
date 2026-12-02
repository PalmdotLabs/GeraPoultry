import { PurchaseWorkspace } from '@/components/admin/purchase-workspace';
export const metadata = { title: 'Medicine and vaccine purchases' };
export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ entry?: string }>;
}) {
  return <PurchaseWorkspace kind="medicine" searchParams={searchParams} />;
}
