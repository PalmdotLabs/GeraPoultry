import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './shadcn.css';
import './styles.css';

export const metadata: Metadata = {
  title: {
    default: 'Gera-G Eggs | Farm administration',
    template: '%s | Gera-G Eggs',
  },
  description:
    'Secure administration for the Poultry Farm & Feed Mill Management System.',
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
