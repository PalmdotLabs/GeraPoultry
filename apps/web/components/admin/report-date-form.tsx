export function ReportDateForm({ date }: { date?: string }) {
  return (
    <form className="admin-form" method="get">
      <div className="flock-fields">
        <label className="field">
          Report date{' '}
          <input type="date" name="date" defaultValue={date} required />
        </label>
        <button className="button button-secondary" type="submit">
          View date
        </button>
      </div>
    </form>
  );
}
