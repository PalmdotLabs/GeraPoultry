import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormFieldLabel } from './form-layout';
import { WorkspaceAction } from './workspace-actions';

export function ReportRangeForm({
  path,
  from,
  to,
}: {
  path: string;
  from?: string;
  to?: string;
}) {
  return (
    <form action={path} method="get" className="flex flex-wrap items-end gap-3">
      <FormFieldLabel>
        From
        <Input type="date" name="from" defaultValue={from} required />
      </FormFieldLabel>
      <FormFieldLabel>
        Through
        <Input type="date" name="to" defaultValue={to} required />
      </FormFieldLabel>
      <Button type="submit">Apply date range</Button>
      <WorkspaceAction href={path}>Today</WorkspaceAction>
    </form>
  );
}
