import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
export function ReportDateForm({ date }: { date?: string }) {
  return (
    <form className="grid min-w-0 gap-4" method="get">
      <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] items-start gap-4">
        <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
          Report date{' '}
          <Input type="date" name="date" defaultValue={date} required />
        </label>
        <Button variant="outline"  type="submit">
          View date
        </Button>
      </div>
    </form>
  );
}
