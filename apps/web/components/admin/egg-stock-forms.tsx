'use client';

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
        <input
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
      <div className="field">
        <label htmlFor="egg-purchase-grade">Egg grade</label>
        <select id="egg-purchase-grade" name="gradeId" required defaultValue="">
          <option value="">Choose an egg grade</option>
          {grades.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <label className="field">
        Supplier or source <input name="sourceName" maxLength={120} required />
      </label>
      <label className="field">
        Purchase date <input name="purchasedOn" type="date" required />
      </label>
      <label className="field">
        Egg count{' '}
        <input
          name="eggCount"
          type="number"
          min={1}
          max={2147483647}
          step={1}
          required
        />
      </label>
      <label className="field">
        Purchase cost (₹)
        <input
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
      <div className="field">
        <label htmlFor="egg-storage-direction">Movement</label>
        <select
          id="egg-storage-direction"
          name="direction"
          defaultValue="store"
        >
          <option value="store">Move to cold storage</option>
          <option value="recover">Recover to available stock</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="egg-storage-grade">Grade to move</label>
        <select id="egg-storage-grade" name="gradeId" required defaultValue="">
          <option value="">Choose an egg grade</option>
          {grades.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
      {!includeDirty && (
        <div className="field">
          <label htmlFor="egg-storage-pool">Stock category</label>
          <select id="egg-storage-pool" name="stockPool" defaultValue="counted">
            <option value="counted">Eggs counted in the stock total</option>
            <option value="dirty">
              Separately counted dirty or stained eggs
            </option>
          </select>
        </div>
      )}
      <label className="field">
        Movement date
        <input name="movedOn" type="date" defaultValue={today} required />
      </label>
      <label className="field">
        Eggs to move
        <input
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
