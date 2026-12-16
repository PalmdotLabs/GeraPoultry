'use client';
import { calculate } from '@/lib/operations';
import { useState, useTransition } from 'react';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FormField, FormFieldLabel } from '@/components/admin/form-layout';
import { checkFeedBatchStock } from '@/app/(protected)/feed-production/actions';
import { FormFeedback } from '@/components/admin/form-feedback';
import { AdminTable } from '@/components/admin/admin-table';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { FormSelect } from '@/components/ui/form-select';
import { SelectItem } from '@/components/ui/select';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

import {
  feedProductionRequestSchema,
  type FeedProductionRequest,
} from '@poultry/validation';
import { adminApi } from './admin-api';
import { OperationForm } from './operation-form';

export function FeedProductionForm({
  versions,
  date,
  initialVersion,
  canPreviewStock,
}: {
  versions: { id: string; name: string; version: number }[];
  date: string;
  initialVersion: string;
  canPreviewStock: boolean;
}) {
  const [formulaVersionId, setFormulaVersionId] = useState(initialVersion);
  const [producedKg, setProducedKg] = useState('');
  const [pending, startTransition] = useTransition();
  const [preview, setPreview] = useState<{
    formulaVersionId: string;
    producedKg: string;
    result: Awaited<ReturnType<typeof checkFeedBatchStock>>;
  }>();
  const result =
    preview?.formulaVersionId === formulaVersionId &&
    preview.producedKg === producedKg
      ? preview.result
      : undefined;

  const verified =
    result?.rows?.length &&
    result.rows.every((row) => row.availableKg !== undefined && !row.short);
  const capacity = result?.rows?.every((row) => row.capacityKg !== undefined)
    ? result.rows.reduce(
        (min, row) =>
          row.capacityKg &&
          min &&
          calculate(row.capacityKg, min, 'subtract')?.startsWith('-')
            ? row.capacityKg
            : min,
        result.rows[0]?.capacityKg,
      )
    : undefined;
  function checkStock() {
    setPreview(undefined);
    startTransition(async () => {
      try {
        const result = await checkFeedBatchStock({
          formulaVersionId,
          producedKg,
        });
        setPreview({ formulaVersionId, producedKg, result });
      } catch {
        setPreview({
          formulaVersionId,
          producedKg,
          result: { error: 'Could not check ingredient stock. Try again.' },
        });
      }
    });
  }

  if (!versions.length)
    return (
      <EmptyRecords>
        Save a feed formula before recording production.
      </EmptyRecords>
    );
  return (
    <OperationForm<FeedProductionRequest>
      label="Record feed batch"
      disabled={canPreviewStock && (pending || !verified)}
      schema={feedProductionRequestSchema}
      submit={adminApi.recordFeedProduction}
      onSaved={() => {
        setFormulaVersionId(initialVersion);
        setProducedKg('');
        setPreview(undefined);
      }}
      makeRequest={(fields, submissionId) => ({
        formulaVersionId: String(fields.get('formulaVersionId')),
        producedOn: String(fields.get('producedOn')),
        producedKg: String(fields.get('producedKg')),
        submissionId,
      })}
    >
      <FormField>
        <Label htmlFor="feed-batch-recipe">Formula version</Label>
        <FormSelect
          id="feed-batch-recipe"
          name="formulaVersionId"
          value={formulaVersionId}
          onValueChange={(value) => {
            setFormulaVersionId(value);
            setPreview(undefined);
          }}
          required
          placeholder="Choose a formula version"
        >
          {versions.map(({ id, name, version }) => (
            <SelectItem key={id} value={id}>
              {name} · Version {version}
            </SelectItem>
          ))}
        </FormSelect>
      </FormField>
      <FormField>
        <DatePicker
          label="Production date"
          name="producedOn"
          defaultValue={date}
          required
        />
      </FormField>
      <FormFieldLabel>
        Batch weight (kg)
        <Input
          name="producedKg"
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]+)?"
          maxLength={40}
          value={producedKg}
          onChange={(event) => {
            setProducedKg(event.target.value);
            setPreview(undefined);
          }}
          required
        />
      </FormFieldLabel>
      {canPreviewStock && (
        <section
          className="col-span-full grid min-w-0 gap-3 border-t pt-4"
          aria-label="Ingredient stock preview"
        >
          <div>
            <Button
              variant="outline"
              type="button"
              disabled={pending || !formulaVersionId || !producedKg}
              onClick={checkStock}
            >
              {pending ? 'Checking stock…' : 'Check ingredient stock'}
            </Button>
          </div>
          {!result && !pending && (
            <p className="text-sm">
              Check stock for this formula and weight before recording
              production.
            </p>
          )}
          {result?.error && (
            <FormFeedback tone="error">{result.error}</FormFeedback>
          )}
          {result?.rows && (
            <>
              <div role="status" className="rounded-lg bg-muted p-3 text-sm">
                <strong>
                  {verified
                    ? 'Enough stock for this batch'
                    : capacity === undefined
                      ? 'Stock unavailable. Check again.'
                      : 'Insufficient ingredients'}
                </strong>
                {verified && result.canEstimate && (
                  <p>
                    {result.estimate
                      ? 'Estimated ingredients · ₹' +
                        result.estimate.total_cost +
                        ' total · ₹' +
                        result.estimate.cost_per_kg +
                        '/kg. Moving weighted average. Final cost is calculated when saved.'
                      : 'Ingredient estimate unavailable. Final cost is calculated when saved.'}
                  </p>
                )}
                {capacity !== undefined && (
                  <p>
                    Maximum from current stock (rounded down to 1 g) ·{' '}
                    {capacity} kg
                  </p>
                )}
                {result.rows
                  .filter((row) => row.short)
                  .map((row) => (
                    <p
                      key={row.ingredientId}
                      className="text-destructive wrap-anywhere"
                    >
                      {row.ingredientName} · short by {row.shortageKg} kg
                    </p>
                  ))}
              </div>
              <AdminTable aria-label="Ingredients for this batch">
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Ingredient</TableHead>
                    <TableHead scope="col">Required (kg)</TableHead>
                    <TableHead scope="col">Available (kg)</TableHead>
                    <TableHead scope="col">Stock check</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.rows.map((row) => (
                    <TableRow key={row.ingredientId}>
                      <TableHead scope="row">{row.ingredientName}</TableHead>
                      <TableCell>
                        <PreviewWeight value={row.requiredKg} />
                      </TableCell>
                      <TableCell>
                        {row.availableKg === undefined ? (
                          'Unavailable'
                        ) : (
                          <PreviewWeight value={row.availableKg} />
                        )}
                      </TableCell>
                      <TableCell
                        className={
                          row.short
                            ? 'font-semibold text-destructive'
                            : undefined
                        }
                      >
                        {row.availableKg === undefined
                          ? 'Unknown'
                          : row.short
                            ? 'Short'
                            : 'Enough'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </AdminTable>
              <p className="text-sm text-muted-foreground">
                Stock is checked again when you post the batch.
              </p>
            </>
          )}
        </section>
      )}
    </OperationForm>
  );
}

function PreviewWeight({ value }: { value: string }) {
  const [whole, fraction = ''] = value.split('.');
  if (fraction.length <= 6) return value;
  return (
    <span title={value}>
      {whole}.{fraction.slice(0, 6)}…
    </span>
  );
}
