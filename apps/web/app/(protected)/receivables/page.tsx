import { EggWorkspace } from '@/components/admin/egg-workspace';
export const metadata = { title: 'Receivables' };
export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ entry?: string; sale?: string; type?: string }>;
}) {
  return <EggWorkspace view="finance" searchParams={searchParams} />;
}
