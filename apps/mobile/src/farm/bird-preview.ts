// Display only. The posting transaction rechecks live balances.
export function birdPreview(
  input: string,
  source: number,
  destination?: number,
) {
  const amount = Number(input.trim());
  if (
    !/^\d+$/.test(input.trim()) ||
    !Number.isSafeInteger(amount) ||
    amount < 1
  )
    return null;
  if (amount > source) return { kind: 'shortage', available: source } as const;
  return {
    kind: 'preview',
    sourceAfter: source - amount,
    destinationAfter:
      destination === undefined ? undefined : destination + amount,
  } as const;
}
