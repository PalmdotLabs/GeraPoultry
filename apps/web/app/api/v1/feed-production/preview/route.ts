import { NextResponse } from 'next/server';
import {
  batchCheckSchema,
  batchCheckResponseSchema,
  feedFormulaCompositionSchema,
} from '@poultry/validation';
import { calculate } from '@/lib/operations';
import { previewFeedBatch } from '@/lib/feed-batch-preview';
import {
  AdministrativeHttpError,
  adminResponseHeaders,
  handleApiError,
  requireAdministrativeAccess,
} from '@/lib/server/admin-api';

export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  const requestId = crypto.randomUUID();
  try {
    const { supabase, session } = await requireAdministrativeAccess(
      request,
      'feed.production.create',
      { requestId },
    );
    const query = batchCheckSchema.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!query.success)
      throw new AdministrativeHttpError(
        400,
        'VALIDATION_ERROR',
        'Choose a version and a positive weight.',
      );
    const { formulaVersionId, producedKg } = query.data;
    const recipe = await supabase
      .from('feed_formula_history')
      .select('basis_kg,composition')
      .eq('id', formulaVersionId)
      .maybeSingle();
    if (recipe.error) throw recipe.error;
    if (!recipe.data?.basis_kg)
      throw new AdministrativeHttpError(
        404,
        'NOT_FOUND',
        'Formula version unavailable.',
      );
    const basisKg = recipe.data.basis_kg;
    const composition = feedFormulaCompositionSchema.parse(
      recipe.data.composition,
    );
    const balances = new Map<string, string>();
    const read = session.permissions.includes('purchases.read');
    if (read) {
      const stock = await supabase
        .from('feed_ingredient_stock')
        .select('id,quantity_kg')
        .in(
          'id',
          composition.map((r) => r.ingredientId),
        );
      if (stock.error) throw stock.error;
      for (const row of stock.data)
        if (row.quantity_kg !== null) balances.set(row.id, row.quantity_kg);
      if (balances.size !== composition.length)
        throw new Error('Incomplete stock');
    }
    const rows = previewFeedBatch(producedKg, basisKg, composition, balances);
    let capacityKg: string | null = null;
    for (const { capacityKg: limit } of rows)
      if (
        limit !== undefined &&
        (capacityKg === null ||
          calculate(limit, capacityKg, 'subtract')?.startsWith('-'))
      )
        capacityKg = limit;
    let estimate = null;
    // The existing estimate RPC also requires admin.access. Never broaden it.
    if (
      read &&
      session.permissions.includes('admin.access') &&
      session.permissions.includes('feed.production.read') &&
      rows.every((r) => !r.short)
    ) {
      const response = await supabase
        .rpc('estimate_feed_cost', {
          p_version: formulaVersionId,
          p_kg: producedKg,
        })
        .maybeSingle();
      estimate = response.data;
    }
    return NextResponse.json(
      batchCheckResponseSchema.parse({
        data: {
          formulaVersionId,
          producedKg,
          basisKg,
          capacityKg,
          rows,
          estimate,
        },
      }),
      { headers: adminResponseHeaders },
    );
  } catch (error) {
    return handleApiError(error, requestId);
  }
}
