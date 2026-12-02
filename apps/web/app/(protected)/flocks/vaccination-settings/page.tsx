import { redirect } from 'next/navigation';

export default function LegacyVaccinationSettingsPage() {
  redirect('/settings/vaccinations');
}
