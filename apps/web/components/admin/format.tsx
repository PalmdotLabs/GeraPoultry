const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Kolkata',
});

export function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Invalid date';
  return `${dateFormatter.format(date)} IST`;
}

export function AdminTimestamp({ value }: { value: string }) {
  return <time dateTime={value}>{formatDate(value)}</time>;
}

const farmDay = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Kolkata',
});
export function dayLabel(value: string) {
  return farmDay.format(new Date(value + 'T00:00:00Z'));
}
