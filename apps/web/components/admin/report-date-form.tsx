import { FormField } from '@/components/admin/form-layout';
import { DatePicker } from '@/components/ui/date-picker';
import { Button } from '@/components/ui/button';
export function ReportDateForm({ date }: { date?: string }) {
  return (
    <form className="flex flex-wrap items-end gap-3" method="get">
      <FormField>
        <DatePicker
          label="Report date"
          name="date"
          defaultValue={date}
          required
        />
      </FormField>
      <Button variant="outline" type="submit">
        View date
      </Button>
    </form>
  );
}
