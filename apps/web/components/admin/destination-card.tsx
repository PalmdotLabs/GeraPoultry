import Link from 'next/link';
import { ArrowUpRight, type LucideIcon } from 'lucide-react';

export function DestinationCard({
  href,
  title,
  description,
  icon: Icon,
  tone,
}: {
  href: string;
  title: string;
  description: string;
  icon: LucideIcon;
  tone?: string;
}) {
  return (
    <Link
      href={href}
      data-tone={tone}
      className="group grid gap-3 rounded-2xl border bg-card p-5 hover:border-input"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="area-icon size-10">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <ArrowUpRight
          className="size-4 shrink-0 text-primary"
          aria-hidden="true"
        />
      </div>
      <div>
        <h2 className="text-base font-semibold group-hover:underline">
          {title}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
    </Link>
  );
}
