import {
  feedProductionRequestSchema,
  type FeedProductionRequest,
} from '@poultry/validation';

export type FeedProductionDraft = Omit<FeedProductionRequest, 'submissionId'>;

export function prepareFeedProduction(
  draft: FeedProductionDraft,
  previous: FeedProductionRequest | null,
  newSubmissionId: () => string,
) {
  const producedKg = draft.producedKg.trim();
  const sameBatch =
    previous?.formulaVersionId === draft.formulaVersionId &&
    previous.producedOn === draft.producedOn &&
    previous.producedKg === producedKg;

  return feedProductionRequestSchema.safeParse({
    ...draft,
    producedKg,
    submissionId: sameBatch ? previous.submissionId : newSubmissionId(),
  });
}
