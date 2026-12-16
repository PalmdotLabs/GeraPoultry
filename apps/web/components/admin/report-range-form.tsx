import { DatePresets } from '@/components/admin/date-presets';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { FormField } from './form-layout';
import { WorkspaceAction } from './workspace-actions';

export function ReportRangeForm({
  path,
  from,
  to,
  resetLabel = 'Reset',
}: {
  path: string;
  from?: string;
  to?: string;
  resetLabel?: string;
}) {
  return (
    <form action={path} method="get" className="flex flex-wrap items-end gap-3">
      <FormField>
        <DatePicker label="From" name="from" defaultValue={from} required />
      </FormField>
      <FormField>
        <DatePicker label="Through" name="to" defaultValue={to} required />
      </FormField>
      <Button type="submit">Apply date range</Button>
      <WorkspaceAction href={path}>{resetLabel}</WorkspaceAction>
      <DatePresets />
    </form>
  );
}
