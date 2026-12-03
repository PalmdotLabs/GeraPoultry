import { getCookieSession } from '@/lib/server/session-context';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/admin/page-header';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { Bird, Egg, Grid2X2, Syringe, Wheat } from 'lucide-react';
import { DestinationCard } from '@/components/admin/destination-card';

const categories = [
  {
    href: '/ingredient-purchases',
    title: 'Ingredients',
    description: 'Receive feed ingredients by supplier and quantity.',
    icon: Wheat,
    tone: 'gold',
  },
  {
    href: '/medicine-purchases',
    title: 'Medicines and vaccines',
    description: 'Review and record supplier purchases for flock care.',
    icon: Syringe,
    tone: 'blue',
  },
  {
    href: '/chick-purchases',
    title: 'Chicks',
    description: 'Link purchase costs and suppliers to flock arrivals.',
    icon: Bird,
  },
  {
    href: '/egg-purchases',
    title: 'Eggs',
    description: 'Receive externally sourced eggs into stock by grade.',
    icon: Egg,
    tone: 'gold',
  },
  {
    href: '/paper-tray-purchases',
    title: 'Paper trays',
    description: 'Record purchases of disposable trays.',
    icon: Grid2X2,
    tone: 'clay',
  },
];

export const metadata = { title: 'Purchases' };

export default async function OtherPurchasesPage() {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated')
    redirect('/login?next=%2Fother-purchases');
  if (
    access.status !== 'authenticated' ||
    !access.session.permissions.some(
      (code) => code === 'purchases.read' || code === 'purchases.create',
    )
  )
    return <AdminForbiddenState />;
  return (
    <>
      <PageHeader
        title="Purchases"
        description="Choose the type of purchase you want to review or record."
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {categories.map((category) => (
          <DestinationCard key={category.href} {...category} />
        ))}
      </div>
    </>
  );
}
