'use client';
import { useState } from 'react';
import { AddFarmSetupRecord } from './farm-setup-screen';
import { ChoiceWithSetup } from './choice-with-setup';
import { Checkbox } from '@/components/ui/checkbox';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FormField, FormFieldLabel } from '@/components/admin/form-layout';
import { Label } from '@/components/ui/label';
import { FormSelect } from '@/components/ui/form-select';
import { SelectItem } from '@/components/ui/select';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';

import {
  eggStockRequestSchema,
  type EggStockRequest,
} from '@poultry/validation';
import { adminApi } from './admin-api';
import { OperationForm } from './operation-form';
import { SetupRequired } from './workspace-actions';

const schema = eggStockRequestSchema;
const submit = adminApi.recordEggStock;

export type ColdStorageLocation = {
  id: string;
  name: string;
  is_active: boolean;
};

export function ColdStorageLocationForm({
  location,
}: {
  location?: ColdStorageLocation;
}) {
  return (
    <OperationForm<EggStockRequest>
      label={location ? 'Save location' : 'Add location'}
      reset={!location}
      schema={schema}
      submit={submit}
      makeRequest={(fields) => {
        const name = String(fields.get('name') ?? '');
        return location
          ? {
              action: 'update-storage-location',
              locationId: location.id,
              name,
              isActive: fields.has('isActive'),
            }
          : { action: 'create-storage-location', name };
      }}
    >
      <FormFieldLabel>
        Facility name{' '}
        <Input
          name="name"
          maxLength={120}
          required
          defaultValue={location?.name}
        />
      </FormFieldLabel>
      {location && (
        <label className="flex items-center gap-2 self-end py-2 text-sm">
          <Checkbox name="isActive" defaultChecked={location.is_active} />
          Accept new sends
        </label>
      )}
    </OperationForm>
  );
}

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
  canManage,
}: {
  grades: Array<{ id: string; name: string }>;
  canManage?: boolean;
}) {
  if (grades.length === 0 && !canManage)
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
      <ChoiceWithSetup
        name="gradeId"
        label="Egg grade"
        choices={grades}
        setup={
          canManage
            ? {
                label: 'Add egg grade',
                form: (onCreated) => (
                  <AddFarmSetupRecord kind="egg-grades" onCreated={onCreated} />
                ),
              }
            : undefined
        }
      />
      <FormFieldLabel>
        Supplier or source <Input name="sourceName" maxLength={120} required />
      </FormFieldLabel>
      <FormField>
        <DatePicker label="Purchase date" name="purchasedOn" required />
      </FormField>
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
  locations,
  canManage,
  includeDirty,
  today,
  direction = 'store',
  selectedGrade,
  selectedLocation,
  balances,
}: {
  grades: Array<{ id: string; name: string }>;
  locations: ColdStorageLocation[];
  canManage: boolean;
  includeDirty: boolean;
  today: string;
  direction?: 'store' | 'recover';
  selectedGrade?: string;
  selectedLocation?: string;
  balances?: {
    grade_id: string;
    location_id: string | null;
    stock_count: string;
    farm_dirty_count: string;
  }[];
}) {
  const [movement, setMovement] = useState(direction);
  const [grade, setGrade] = useState(selectedGrade ?? '');
  const [locationId, setLocationId] = useState(selectedLocation ?? '');
  const [pool, setPool] = useState('counted');
  const sending = movement === 'store';
  const choices = sending
    ? locations.filter((location) => location.is_active)
    : locations;
  const selected = choices.find((location) => location.id === locationId);
  const balance = balances?.find(
    (row) =>
      row.location_id === (sending ? null : selected?.id) &&
      row.grade_id === grade,
  );
  const facility = selected?.name ?? 'Cold storage location';
  const sourceName = sending ? 'Available at farm' : facility;
  const destination = sending ? facility : 'Available at farm';
  const quantity =
    balances && grade && (sending || selected)
      ? ((pool === 'dirty'
          ? balance?.farm_dirty_count
          : balance?.stock_count) ?? '0')
      : undefined;
  if (!grades.length)
    return (
      <EmptyRecords>
        Add an egg grade before recording a stock movement.
      </EmptyRecords>
    );

  return (
    <OperationForm<EggStockRequest>
      label="Record stock movement"
      disabled={!selected || !grade}
      onSaved={() => {
        setMovement(direction);
        setGrade(selectedGrade ?? '');
        setLocationId(selectedLocation ?? '');
        setPool('counted');
      }}
      schema={schema}
      submit={submit}
      makeRequest={(fields, submissionId) => ({
        action: 'storage',
        locationId: String(fields.get('locationId') ?? ''),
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
        <FormSelect
          id="egg-storage-direction"
          name="direction"
          value={movement}
          onValueChange={(value) => {
            const next = value === 'recover' ? 'recover' : 'store';
            setMovement(next);
            if (next === 'store' && !selected?.is_active) setLocationId('');
          }}
        >
          <SelectItem value="store">Send to cold storage</SelectItem>
          <SelectItem value="recover">Recover to farm</SelectItem>
        </FormSelect>
      </FormField>
      {choices.length ? (
        <FormField>
          <Label htmlFor="egg-storage-location">
            {sending ? 'Destination facility' : 'Source facility'}
          </Label>
          <FormSelect
            id="egg-storage-location"
            name="locationId"
            required
            value={selected?.id ?? ''}
            onValueChange={setLocationId}
            placeholder="Choose a cold storage location"
          >
            {choices.map(({ id, name, is_active }) => (
              <SelectItem key={id} value={id}>
                {name}
                {is_active ? '' : ' (inactive)'}
              </SelectItem>
            ))}
          </FormSelect>
        </FormField>
      ) : (
        <SetupRequired
          canManage={canManage}
          links={[
            {
              href: '/farm-setup/cold-storage-locations',
              label: 'Manage cold storage locations',
            },
          ]}
        >
          {sending
            ? 'An active cold storage location is required to send eggs.'
            : 'Set up a cold storage location before recovering eggs.'}
        </SetupRequired>
      )}
      <FormField>
        <Label htmlFor="egg-storage-grade">Grade to move</Label>
        <FormSelect
          id="egg-storage-grade"
          name="gradeId"
          required
          value={grade}
          onValueChange={setGrade}
          placeholder="Choose an egg grade"
        >
          {grades.map(({ id, name }) => (
            <SelectItem key={id} value={id}>
              {name}
            </SelectItem>
          ))}
        </FormSelect>
      </FormField>
      {!includeDirty && (
        <FormField>
          <Label htmlFor="egg-storage-pool">Stock category</Label>
          <FormSelect
            id="egg-storage-pool"
            name="stockPool"
            value={pool}
            onValueChange={setPool}
          >
            <SelectItem value="counted">
              Eggs counted in the stock total
            </SelectItem>
            <SelectItem value="dirty">
              Separately counted dirty or stained eggs
            </SelectItem>
          </FormSelect>
        </FormField>
      )}
      <div className="col-span-full rounded-md bg-muted p-3 text-sm">
        <p>
          {sourceName} → {destination}
        </p>
        {quantity !== undefined && (
          <p>
            <strong>{BigInt(quantity).toLocaleString('en-IN')}</strong> eggs at
            source
          </p>
        )}
      </div>
      <FormField>
        <DatePicker
          label="Movement date"
          name="movedOn"
          defaultValue={today}
          required
        />
      </FormField>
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
