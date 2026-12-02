import { FormFieldLabel } from '@/components/admin/form-layout';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
export function ReportDateForm({ date }: { date?: string }) {
  return (
    <form className="flex flex-wrap items-end gap-3" method="get">
      <FormFieldLabel>
        Report date{' '}
        <Input type="date" name="date" defaultValue={date} required />
      </FormFieldLabel>
      <Button variant="outline" type="submit">
        View date
      </Button>
    </form>
  );
}
