'use client';

import {
  feedProductionRequestSchema,
  type FeedProductionRequest,
} from '@poultry/validation';
import { adminApi } from './admin-api';
import { OperationForm } from './operation-form';

export function FeedProductionForm({
  versions,
  date,
}: {
  versions: { id: string; name: string; version: number }[];
  date: string;
}) {
  if (!versions.length)
    return <p>Save a feed formula before recording production.</p>;
  return (
    <OperationForm<FeedProductionRequest>
      label="Record feed batch"
      schema={feedProductionRequestSchema}
      submit={adminApi.recordFeedProduction}
      makeRequest={(fields, submissionId) => ({
        formulaVersionId: String(fields.get('formulaVersionId')),
        producedOn: String(fields.get('producedOn')),
        producedKg: String(fields.get('producedKg')),
        submissionId,
      })}
    >
      <div className="field">
        <label htmlFor="feed-batch-recipe">Formula version</label>
        <select
          id="feed-batch-recipe"
          name="formulaVersionId"
          defaultValue=""
          required
        >
          <option value="">Choose a formula version</option>
          {versions.map(({ id, name, version }) => (
            <option key={id} value={id}>
              {name} · Version {version}
            </option>
          ))}
        </select>
      </div>
      <label className="field">
        Production date
        <input type="date" name="producedOn" defaultValue={date} required />
      </label>
      <label className="field">
        Batch weight (kg)
        <input
          name="producedKg"
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]+)?"
          maxLength={40}
          required
        />
      </label>
    </OperationForm>
  );
}
