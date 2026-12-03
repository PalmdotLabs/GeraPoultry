import type { ReactNode } from 'react';
import { BrandLogo } from '@/components/brand-logo';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
} from '@/components/ui/card';

export function AuthLayout({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="grid min-h-dvh bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="auth-image m-3 hidden min-h-[calc(100dvh-1.5rem)] flex-col justify-end rounded-2xl p-10 lg:flex xl:p-14">
        <p className="font-serif text-5xl tracking-tight xl:text-6xl">
          Gera-G Eggs
        </p>
        <p className="mt-2 text-sm font-medium text-[#f2daaa]">
          Poultry farm and feed mill
        </p>
      </div>
      <div className="grid place-items-center px-4 py-8 sm:px-8">
        <div className="grid w-full max-w-md gap-5">
          <div className="flex items-center gap-4">
            <BrandLogo />
            <p className="text-sm font-medium text-muted-foreground">
              Farm administration
            </p>
          </div>
          <Card className="auth-card gap-6 rounded-2xl py-6 sm:py-8">
            <CardHeader>
              <h1 className="text-2xl sm:text-3xl">{title}</h1>
              <CardDescription>{description}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">{children}</CardContent>
            {footer && (
              <CardFooter className="border-t text-sm text-muted-foreground">
                {footer}
              </CardFooter>
            )}
          </Card>
        </div>
      </div>
    </main>
  );
}
