'use client';
import { Checkbox } from '@/components/ui/checkbox';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FormField, FormFieldLabel } from '@/components/admin/form-layout';
import { Label } from '@/components/ui/label';
import {
  NativeSelect,
  NativeSelectOption,
} from '@/components/ui/native-select';
import { Input } from '@/components/ui/input';

import {
  eggStockRequestSchema,
  type EggStockRequest,
} from '@poultry/validation';
import { adminApi } from './admin-api';
import { OperationForm } from './operation-form';

const schema = eggStockRequestSchema;
const submit = adminApi.recordEggStock;

export function EggStockSettingsForm({
  includeDirty,
}: {
  includeDirty: boolean;
}) {
  return (
    <OperationForm<EggStockRequest>
      label="Save stock setting"
      reset={false}
      schema={schema}
      submit={submit}
      makeRequest={(fields) => ({
        action: 'settings',
        includeDirty: fields.has('includeDirty'),
      })}
    >
      <label className="flex items-start gap-3 rounded-md border p-3 text-sm">
        <Checkbox
          className="mt-0.5"
          name="includeDirty"
          defaultChecked={includeDirty}
        />{' '}
        Include dirty or stained eggs in stock totals
      </label>
    </OperationForm>
  );
}

export function EggPurchaseForm({
  grades,
}: {
  grades: Array<{ id: string; name: string }>;
}) {
  if (grades.length === 0)
    return (
      <EmptyRecords>
        Add an egg grade in Farm setup before recording a purchase.
      </EmptyRecords>
    );
  return (
    <OperationForm<EggStockRequest>
      label="Record egg purchase"
      schema={schema}
      submit={submit}
      makeRequest={(fields, submissionId) => ({
        action: 'purchase',
        submissionId,
        gradeId: String(fields.get('gradeId')),
        sourceName: String(fields.get('sourceName')),
        purchasedOn: String(fields.get('purchasedOn')),
        eggCount: Number(fields.get('eggCount')),
        purchaseCost: String(fields.get('purchaseCost')),
      })}
    >
      <FormField>
        <Label htmlFor="egg-purchase-grade">Egg grade</Label>
        <NativeSelect
          id="egg-purchase-grade"
          name="gradeId"
          required
          defaultValue=""
        >
          <NativeSelectOption value="">Choose an egg grade</NativeSelectOption>
          {grades.map(({ id, name }) => (
            <NativeSelectOption key={id} value={id}>
              {name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      <FormFieldLabel>
        Supplier or source <Input name="sourceName" maxLength={120} required />
      </FormFieldLabel>
      <FormFieldLabel>
        Purchase date <Input name="purchasedOn" type="date" required />
      </FormFieldLabel>
      <FormFieldLabel>
        Egg count{' '}
        <Input
          name="eggCount"
          type="number"
          min={1}
          max={2147483647}
          step={1}
          required
        />
      </FormFieldLabel>
      <FormFieldLabel>
        Purchase cost (₹)
        <Input
          name="purchaseCost"
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]+)?"
          maxLength={40}
          required
        />
      </FormFieldLabel>
    </OperationForm>
  );
}

export function EggStorageForm({
  grades,
  includeDirty,
  today,
  direction = 'store',
  selectedGrade,
}: {
  grades: Array<{ id: string; name: string }>;
  includeDirty: boolean;
  today: string;
  direction?: 'store' | 'recover';
  selectedGrade?: string;
}) {
  if (!grades.length)
    return (
      <EmptyRecords>
        Add an egg grade before recording a stock movement.
      </EmptyRecords>
    );

  return (
    <OperationForm<EggStockRequest>
      label="Record stock movement"
      schema={schema}
      submit={submit}
      makeRequest={(fields, submissionId) => ({
        action: 'storage',
        gradeId: String(fields.get('gradeId')),
        direction: fields.get('direction') === 'recover' ? 'recover' : 'store',
        movedOn: String(fields.get('movedOn')),
        eggCount: Number(fields.get('eggCount')),
        dirtyOnly: fields.get('stockPool') === 'dirty',
        submissionId,
      })}
    >
      <FormField>
        <Label htmlFor="egg-storage-direction">Movement</Label>
        <NativeSelect
          id="egg-storage-direction"
          name="direction"
          defaultValue={direction}
        >
          <NativeSelectOption value="store">
            Move to cold storage
          </NativeSelectOption>
          <NativeSelectOption value="recover">
            Recover to available stock
          </NativeSelectOption>
        </NativeSelect>
      </FormField>
      <FormField>
        <Label htmlFor="egg-storage-grade">Grade to move</Label>
        <NativeSelect
          id="egg-storage-grade"
          name="gradeId"
          required
          defaultValue={selectedGrade ?? ''}
        >
          <NativeSelectOption value="">Choose an egg grade</NativeSelectOption>
          {grades.map(({ id, name }) => (
            <NativeSelectOption key={id} value={id}>
              {name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      {!includeDirty && (
        <FormField>
          <Label htmlFor="egg-storage-pool">Stock category</Label>
          <NativeSelect
            id="egg-storage-pool"
            name="stockPool"
            defaultValue="counted"
          >
            <NativeSelectOption value="counted">
              Eggs counted in the stock total
            </NativeSelectOption>
            <NativeSelectOption value="dirty">
              Separately counted dirty or stained eggs
            </NativeSelectOption>
          </NativeSelect>
        </FormField>
      )}
      <FormFieldLabel>
        Movement date
        <Input name="movedOn" type="date" defaultValue={today} required />
      </FormFieldLabel>
      <FormFieldLabel>
        Eggs to move
        <Input
          name="eggCount"
          type="number"
          min={1}
          max={2147483647}
          step={1}
          required
        />
      </FormFieldLabel>
    </OperationForm>
  );
}
