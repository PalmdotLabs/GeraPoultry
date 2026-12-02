import { reportDateSchema } from '@poultry/validation';

const farmDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' });

export function currentFarmDate() {
  return farmDate.format(new Date());
}

export function resolveReportDate(input: string | string[] | undefined) {
  return reportDateSchema.safeParse(input ?? currentFarmDate());
}

export function resolveReportRange(
  input: {
    from?: string | string[];
    to?: string | string[];
    date?: string | string[];
  },
  defaultDate = currentFarmDate(),
) {
  const legacyDate =
    input.from === undefined && input.to === undefined ? input.date : undefined;
  const from = reportDateSchema.safeParse(
    input.from ?? legacyDate ?? input.to ?? defaultDate,
  );
  const to = reportDateSchema.safeParse(
    input.to ?? legacyDate ?? input.from ?? defaultDate,
  );

  return {
    from: from.success ? from.data : undefined,
    to: to.success ? to.data : undefined,
    valid: from.success && to.success && from.data <= to.data,
  };
}

export function reportRangeParams(from?: string, to?: string) {
  return new URLSearchParams({ from: from ?? '', to: to ?? '' });
}
