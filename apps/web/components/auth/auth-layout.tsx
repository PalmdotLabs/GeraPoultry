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
    <main className="grid min-h-dvh place-items-center bg-background px-4 py-8 sm:px-8">
      <div className="grid w-full max-w-md gap-5">
        <div className="flex items-center gap-4">
          <BrandLogo />
          <p className="text-sm font-medium text-muted-foreground">
            Farm administration
          </p>
        </div>
        <Card className="gap-5 py-5 sm:py-6">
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
    </main>
  );
}
