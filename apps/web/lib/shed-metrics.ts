const scale = 10n ** 40n;

export function feedUnits(kg: string) {
  const [whole, fraction = ''] = kg.split('.');
  return BigInt(whole) * scale + BigInt(fraction.padEnd(40, '0'));
}

export function formatFeed(units: bigint) {
  const magnitude = units < 0n ? -units : units;
  const whole = (magnitude / scale).toLocaleString('en-IN');
  const fraction = (magnitude % scale)
    .toString()
    .padStart(40, '0')
    .replace(/0+$/, '');
  return `${units < 0n ? '−' : ''}${whole}${fraction ? `.${fraction}` : ''} kg`;
}

export function flockAge(
  flock: {
    arrival_date: string;
    age_at_arrival: number;
    age_unit: string;
  },
  today: string,
) {
  if (flock.arrival_date > today) return 'Arrives ' + flock.arrival_date;
  const days =
    flock.age_at_arrival * (flock.age_unit === 'weeks' ? 7 : 1) +
    (Date.parse(today) - Date.parse(flock.arrival_date)) / 86_400_000;
  const weeks = Math.floor(days / 7);
  const remainder = days % 7;
  return [
    weeks ? `${weeks} ${weeks === 1 ? 'week' : 'weeks'}` : '',
    remainder || !weeks
      ? `${remainder} ${remainder === 1 ? 'day' : 'days'}`
      : '',
  ]
    .filter(Boolean)
    .join(' ');
}
