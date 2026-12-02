'use client';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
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
      <label>
        <input className="mt-0.5 size-4 shrink-0 accent-primary"
          type="checkbox"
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
    return <p>Add an egg grade in Farm setup before recording a purchase.</p>;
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
      <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
        <Label htmlFor="egg-purchase-grade">Egg grade</Label>
        <NativeSelect id="egg-purchase-grade" name="gradeId" required defaultValue="">
          <NativeSelectOption value="">Choose an egg grade</NativeSelectOption>
          {grades.map(({ id, name }) => (
            <NativeSelectOption key={id} value={id}>
              {name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
        Supplier or source <Input name="sourceName" maxLength={120} required />
      </label>
      <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
        Purchase date <Input name="purchasedOn" type="date" required />
      </label>
      <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
        Egg count{' '}
        <Input
          name="eggCount"
          type="number"
          min={1}
          max={2147483647}
          step={1}
          required
        />
      </label>
      <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
        Purchase cost (₹)
        <Input
          name="purchaseCost"
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]+)?"
          maxLength={40}
          required
        />
      </label>
    </OperationForm>
  );
}

export function EggStorageForm({
  grades,
  includeDirty,
  today,
}: {
  grades: Array<{ id: string; name: string }>;
  includeDirty: boolean;
  today: string;
}) {
  if (!grades.length)
    return <p>Add an egg grade before recording a stock movement.</p>;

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
      <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
        <Label htmlFor="egg-storage-direction">Movement</Label>
        <NativeSelect
          id="egg-storage-direction"
          name="direction"
          defaultValue="store"
        >
          <NativeSelectOption value="store">Move to cold storage</NativeSelectOption>
          <NativeSelectOption value="recover">Recover to available stock</NativeSelectOption>
        </NativeSelect>
      </div>
      <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
        <Label htmlFor="egg-storage-grade">Grade to move</Label>
        <NativeSelect id="egg-storage-grade" name="gradeId" required defaultValue="">
          <NativeSelectOption value="">Choose an egg grade</NativeSelectOption>
          {grades.map(({ id, name }) => (
            <NativeSelectOption key={id} value={id}>
              {name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      {!includeDirty && (
        <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
          <Label htmlFor="egg-storage-pool">Stock category</Label>
          <NativeSelect id="egg-storage-pool" name="stockPool" defaultValue="counted">
            <NativeSelectOption value="counted">Eggs counted in the stock total</NativeSelectOption>
            <NativeSelectOption value="dirty">
              Separately counted dirty or stained eggs
            </NativeSelectOption>
          </NativeSelect>
        </div>
      )}
      <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
        Movement date
        <Input name="movedOn" type="date" defaultValue={today} required />
      </label>
      <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
        Eggs to move
        <Input
          name="eggCount"
          type="number"
          min={1}
          max={2147483647}
          step={1}
          required
        />
      </label>
    </OperationForm>
  );
}
