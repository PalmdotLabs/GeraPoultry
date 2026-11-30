import { reportDateSchema } from '@poultry/validation';

const farmDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' });

export function currentFarmDate() {
  return farmDate.format(new Date());
}

export function resolveReportDate(input: string | string[] | undefined) {
  return reportDateSchema.safeParse(input ?? currentFarmDate());
}
