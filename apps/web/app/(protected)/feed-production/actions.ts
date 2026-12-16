'use server';

import {
  feedFormulaCompositionSchema,
  feedProductionRequestSchema,
} from '@poultry/validation';
import { previewFeedBatch } from '@/lib/feed-batch-preview';
import { getCookieSession } from '@/lib/server/session-context';

const previewSchema = feedProductionRequestSchema.pick({
  formulaVersionId: true,
  producedKg: true,
});

export async function checkFeedBatchStock(input: {
  formulaVersionId: string;
  producedKg: string;
}) {
  const access = await getCookieSession();
  if (
    access.status !== 'authenticated' ||
    !['admin.access', 'feed.production.create', 'purchases.read'].every(
      (code) => access.session.permissions.includes(code),
    )
  ) {
    return { error: 'You do not have access to preview ingredient stock.' };
  }
  const parsed = previewSchema.safeParse(input);
  if (!parsed.success) {
    return {
      error: 'Choose a formula version and enter a positive batch weight.',
    };
  }

  const { formulaVersionId, producedKg } = parsed.data;
  const recipe = await access.supabase
    .from('feed_formula_history')
    .select('basis_kg,composition')
    .eq('id', formulaVersionId)
    .maybeSingle();
  const basisKg = recipe.data?.basis_kg;
  const composition = feedFormulaCompositionSchema.safeParse(
    recipe.data?.composition,
  );
  if (
    recipe.error ||
    !basisKg ||
    !composition.success ||
    !composition.data.length
  ) {
    return { error: 'Could not load this formula for a stock preview.' };
  }
  const stock = await access.supabase
    .from('feed_ingredient_stock')
    .select('id,quantity_kg')
    .in(
      'id',
      composition.data.map(({ ingredientId }) => ingredientId),
    );
  if (stock.error) {
    return { error: 'Could not check ingredient stock. Try again.' };
  }
  const balances = new Map(
    stock.data.flatMap(({ id, quantity_kg }) =>
      id && quantity_kg !== null ? [[id, quantity_kg] as const] : [],
    ),
  );
  const rows = previewFeedBatch(
    producedKg,
    basisKg,
    composition.data,
    balances,
  );
  const canEstimate = access.session.permissions.includes(
    'feed.production.read',
  );
  const estimate =
    canEstimate && rows.every((r) => !r.short && r.availableKg !== undefined)
      ? await access.supabase
          .rpc('estimate_feed_cost', {
            p_version: formulaVersionId,
            p_kg: producedKg,
          })
          .maybeSingle()
      : null;
  return { rows, estimate: estimate?.data, canEstimate };
}
