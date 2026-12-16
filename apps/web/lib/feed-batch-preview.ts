const scaleDigits = 96;
const scale = 10n ** BigInt(scaleDigits);

function weightUnits(weight: string) {
  const [whole, fraction = ''] = weight.split('.');
  return BigInt(whole + fraction.padEnd(scaleDigits, '0'));
}

function decimalWeight(units: bigint) {
  const fraction = (units % scale).toString().padStart(scaleDigits, '0');
  const decimals = fraction.replace(/0+$/, '');
  return decimals ? `${units / scale}.${decimals}` : String(units / scale);
}

export function previewFeedBatch(
  producedKg: string,
  basisKg: string,
  composition: readonly {
    ingredientId: string;
    ingredientName: string;
    quantityKg: string;
  }[],
  stock: ReadonlyMap<string, string>,
) {
  const target = weightUnits(producedKg);
  const basis = weightUnits(basisKg);
  let recipeWeight = 0n;
  let previousBoundary = 0n;
  // The posting RPC rounds cumulative weights in ingredient ID order.
  return composition
    .toSorted((a, b) => a.ingredientId.localeCompare(b.ingredientId))
    .map(({ ingredientId, ingredientName, quantityKg }) => {
      recipeWeight += weightUnits(quantityKg);
      const boundary = (target * recipeWeight + basis / 2n) / basis;
      const required = boundary - previousBoundary;
      previousBoundary = boundary;
      const availableKg = stock.get(ingredientId);
      return {
        ingredientId,
        ingredientName,
        requiredKg: decimalWeight(required),
        shortageKg:
          availableKg !== undefined && required > weightUnits(availableKg)
            ? decimalWeight(required - weightUnits(availableKg))
            : '0',
        capacityKg:
          availableKg === undefined
            ? undefined
            : decimalWeight(
                ((weightUnits(availableKg) * basis) /
                  weightUnits(quantityKg) /
                  (scale / 1000n)) *
                  (scale / 1000n),
              ),
        availableKg,
        short: availableKg !== undefined && weightUnits(availableKg) < required,
      };
    });
}
