import { Button } from '@/components/ui/button';

export function SectionLinks({
  sections,
}: {
  sections: readonly ({ id: string; title: string } | false)[];
}) {
  const visible = sections.filter((section) => section !== false);
  if (visible.length < 2) return null;

  return (
    <nav aria-label="On this page" className="flex flex-wrap gap-2">
      {visible.map(({ id, title }) => (
        <Button key={id} asChild variant="outline" size="sm">
          <a href={`#${id}`}>{title}</a>
        </Button>
      ))}
    </nav>
  );
}
