import type { DraftExit } from './FarmDraftGate';
import { CheckpointError } from '../farm/operation-recovery';
import { ChoiceField } from '../components/ChoiceField';
import { TaskScreen } from '../components/TaskScreen';
import { isDefiniteRejection, withSubmissionTimeout } from '../farm/submission';
import { MetricTile } from '../components/MetricTile';
import { randomUUID } from 'expo-crypto';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { ApiClientError, type ApiClient } from '@poultry/api-client';
import type { CreateFlockRequest, FarmSetupRecord } from '@poultry/validation';
import { AppButton } from '../components/AppButton';
import { DateField } from '../components/DateField';
import { FormField } from '../components/FormField';
import { Message } from '../components/Message';
import {
  flockAllocation,
  loadPurchaseSuppliers,
  remainingForPlacement,
  stageChoices,
  newFlockArrivalDraft,
  parseFlockArrival,
  type FlockArrivalDraft,
  type PlacementDraft,
} from '../farm/flock-arrival';
import { colors, panel } from '../theme';

const stages = [
  { id: '', name: 'Leave unset' },
  ...stageChoices.map((name) => ({ id: name, name })),
  { id: 'Custom', name: 'Custom stage' },
];
type Setup =
  | { status: 'ready'; breeds: FarmSetupRecord[]; sheds: FarmSetupRecord[] }
  | { status: 'error'; verify: boolean };

const labels: Record<string, string> = {
  batchCode: 'Enter the batch code.',
  initialStage: 'Enter the initial stage name.',
  'purchase.supplierId': 'Choose a chick supplier.',
  'purchase.purchasedOn': 'Choose the purchase date.',
  'purchase.purchaseCost':
    'Enter the total purchase cost as a non-negative amount.',
  breedId: 'Choose a breed.',
  arrivalDate: 'Choose a valid date.',
  ageAtArrival: 'Enter the age as a whole number, including zero.',
  birdsHoused: 'Enter a positive whole number of birds.',
};
const counts = new Intl.NumberFormat('en-IN');

interface Props {
  initialDraft?: FlockArrivalDraft;
  onDraftExit: DraftExit;
  initialShedId: string;
  canSetInitialStage: boolean;
  canIncludeChicks: boolean;
  apiClient: ApiClient;
  refreshing: boolean;
  refreshError: string | null;
  onClose: () => void;
  onVerify: () => Promise<void>;
  onViewFlocks?: () => void;
}

export function FlockArrivalScreen({
  initialShedId,
  canSetInitialStage,
  canIncludeChicks,
  apiClient,
  refreshing,
  refreshError,
  initialDraft,
  onDraftExit,
  onClose,
  onVerify,
  onViewFlocks,
}: Props) {
  const [draft, setDraft] = useState(
    () => initialDraft ?? newFlockArrivalDraft(randomUUID(), initialShedId),
  );
  const [edited, setEdited] = useState(!!initialDraft);
  const [suppliers, setSuppliers] = useState<
    FarmSetupRecord[] | 'error' | null
  >(null);
  const [supplierAttempt, setSupplierAttempt] = useState(0);
  const purchase = draft.purchase;
  const includePurchase = !!purchase && canIncludeChicks;
  const [setup, setSetup] = useState<Setup | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState<CreateFlockRequest | null>(
    null,
  );
  const [receipt, setReceipt] = useState<
    (CreateFlockRequest & { id: string }) | null
  >(null);
  const posting = useRef(false);
  const blocked = !!refreshError;

  useEffect(() => {
    if (blocked) return;
    const controller = new AbortController();
    const { signal } = controller;
    void Promise.all([
      apiClient.listFarmSetup('breeds', { signal }),
      apiClient.listFarmSetup('sheds', { signal }),
    ]).then(
      ([breeds, sheds]) => {
        if (!signal.aborted) setSetup({ status: 'ready', breeds, sheds });
      },
      (error: unknown) => {
        if (signal.aborted) return;
        setSetup({
          status: 'error',
          verify:
            error instanceof ApiClientError &&
            (error.status === 401 || error.status === 403),
        });
      },
    );
    return () => controller.abort();
  }, [apiClient, attempt, blocked]);

  useEffect(() => {
    if (blocked || !includePurchase || unconfirmed || receipt) return;
    const controller = new AbortController();
    const { signal } = controller;
    void loadPurchaseSuppliers(apiClient, signal).then(
      (records) => {
        if (!signal.aborted) setSuppliers(records);
      },
      () => {
        if (!signal.aborted) setSuppliers('error');
      },
    );
    return () => controller.abort();
  }, [
    apiClient,
    blocked,
    includePurchase,
    supplierAttempt,
    receipt,
    unconfirmed,
  ]);

  function back() {
    if (posting.current) return;
    if (!edited || receipt) {
      onClose();
      return;
    }
    if (unconfirmed) onClose();
    else onDraftExit(draft);
  }

  function edit(fields: Partial<FlockArrivalDraft>) {
    setDraft((previous) => ({ ...previous, ...fields }));
    setEdited(true);
    setIssues({});
    setSaveError(null);
  }

  function editPlacement(
    rowId: string,
    fields: Partial<Pick<PlacementDraft, 'shedId' | 'birdCount'>>,
  ) {
    edit({
      placements: draft.placements.map((row) =>
        row.rowId === rowId ? { ...row, ...fields } : row,
      ),
    });
  }

  function reloadSetup() {
    setSetup(null);
    setAttempt((previous) => previous + 1);
  }

  const accessChanged =
    (!canSetInitialStage && !!draft.stage) || (!canIncludeChicks && !!purchase);
  const supplierOptions = Array.isArray(suppliers) ? suppliers : [];
  async function save() {
    if (posting.current || blocked || refreshing || accessChanged) return;

    let request = unconfirmed;
    if (!request) {
      if (setup?.status !== 'ready') return;
      const errors: Record<string, string> = {};
      if (!setup.breeds.some((row) => row.id === draft.breedId))
        errors.breedId = labels.breedId;
      draft.placements.forEach((placement, index) => {
        if (!setup.sheds.some((row) => row.id === placement.shedId))
          errors['placements.' + index + '.shedId'] =
            'Choose an available shed.';
      });
      if (
        purchase &&
        !supplierOptions.some((row) => row.id === purchase.supplierId)
      )
        errors['purchase.supplierId'] = labels['purchase.supplierId'];
      if (Object.keys(errors).length) {
        setIssues(errors);
        return;
      }
      const result = parseFlockArrival(draft, randomUUID());
      if (!result.success) {
        const errors: Record<string, string> = {};
        for (const { path, message } of result.error.issues) {
          const field =
            path[0] === 'purchase' ? path.join('.') : String(path[0]);
          if (field === 'placements' && path.length > 1) {
            errors[path.join('.')] =
              path[2] === 'shedId'
                ? 'Choose a shed.'
                : 'Enter a positive whole number of birds.';
          } else {
            errors[field] = labels[field] ?? message;
          }
        }
        setIssues(errors);
        setSaveError('Check the highlighted fields and placements.');
        return;
      }
      request = result.data;
    }

    posting.current = true;
    setPending(true);
    setSaveError(null);
    try {
      const saved = await withSubmissionTimeout((signal) =>
        apiClient.createFlock(request, { signal }),
      );
      setUnconfirmed(null);
      setReceipt({
        id: saved.id,
        ...request,
      });
    } catch (error) {
      const batchIssue =
        error instanceof ApiClientError
          ? error.issues.find(({ path }) => path[0] === 'batchCode')
          : undefined;
      if (batchIssue && !unconfirmed && isDefiniteRejection(error)) {
        setUnconfirmed(null);
        setIssues({ batchCode: batchIssue.message });
      } else if (error instanceof CheckpointError) {
        setSaveError(error.message);
      } else if (!isDefiniteRejection(error)) {
        setUnconfirmed(request);
        setSaveError(
          'Could not confirm the save. Retry the same submission when connected.',
        );
      } else if (error.status === 401 || error.status === 403) {
        setSaveError(
          'Your account could not register this flock. Verify access and try again.',
        );
        void onVerify();
      } else {
        setSaveError(
          error.status === 409
            ? 'The arrival conflicts with an existing record. Check the batch code before trying again.'
            : 'The server rejected this arrival. Check the details or contact your administrator.',
        );
      }
    } finally {
      posting.current = false;
      setPending(false);
    }
  }

  const sheds = setup?.status === 'ready' ? setup.sheds : [];
  const breeds = setup?.status === 'ready' ? setup.breeds : [];
  const allocation = flockAllocation(draft);
  const locked = pending || refreshing;
  const saved = receipt ?? unconfirmed;
  const summary = saved && (
    <View style={styles.card}>
      <Text style={styles.label}>
        {saved.batchCode} · {counts.format(saved.birdsHoused)} birds
      </Text>
      <Text style={styles.body}>
        {breeds.find((row) => row.id === saved.breedId)?.name ?? 'Breed'} ·{' '}
        {saved.arrivalDate}
      </Text>
      {canSetInitialStage && saved.initialStage && (
        <Text style={styles.body}>Initial stage · {saved.initialStage}</Text>
      )}
      {saved.placements.map((placement) => (
        <Text key={placement.shedId} style={styles.body}>
          {sheds.find((row) => row.id === placement.shedId)?.name ??
            placement.shedId}{' '}
          · {counts.format(placement.birdCount)} birds
        </Text>
      ))}
      {canIncludeChicks && saved.purchase && (
        <Text style={styles.body}>
          Chick purchase ·{' '}
          {supplierOptions.find((row) => row.id === saved.purchase?.supplierId)
            ?.name ?? saved.purchase.supplierId}{' '}
          · {saved.purchase.purchasedOn} · ₹{saved.purchase.purchaseCost}
        </Text>
      )}
      {unconfirmed && (
        <Text selectable style={styles.body}>
          Submission {unconfirmed.submissionId}
        </Text>
      )}
    </View>
  );

  return (
    <TaskScreen
      key={receipt ? 'receipt' : unconfirmed ? 'retry' : 'form'}
      title="Register flock arrival"
      onBack={back}
      backLabel="Back to Work"
      disabled={pending}
      errors={!blocked && !saved ? issues : undefined}
    >
      {refreshError ? (
        <>
          <Message tone="error">{refreshError}</Message>
          <AppButton
            label="Verify account"
            onPress={() => void onVerify()}
            pending={refreshing}
          />
        </>
      ) : receipt ? (
        <>
          <Message tone="success">{`${receipt.batchCode} registered with ${counts.format(receipt.birdsHoused)} birds.`}</Message>
          {summary}
          <Text selectable style={styles.body}>
            Reference {receipt.id}
          </Text>
          <AppButton
            label="Register another flock"
            disabled={refreshing}
            onPress={() => {
              setDraft(newFlockArrivalDraft(randomUUID(), initialShedId));
              setEdited(false);
              setSuppliers(null);
              setIssues({});
              setSaveError(null);
              setReceipt(null);
            }}
          />
          {onViewFlocks && (
            <AppButton
              label="View flock counts"
              onPress={onViewFlocks}
              disabled={refreshing}
              variant="secondary"
            />
          )}
        </>
      ) : unconfirmed ? (
        <>
          <Message tone="error">
            {saveError ?? 'The save is awaiting confirmation.'}
          </Message>
          {summary}
          {accessChanged && (
            <Message tone="error">
              Access changed. Ask an administrator to reconcile this submission
              before starting another arrival.
            </Message>
          )}
          <AppButton
            label="Retry submission"
            pending={pending}
            disabled={refreshing || accessChanged}
            onPress={() => void save()}
          />
        </>
      ) : !setup ? (
        <>
          <ActivityIndicator color={colors.greenDark} />
          <Text accessibilityLiveRegion="polite" style={styles.body}>
            Loading breeds and sheds…
          </Text>
        </>
      ) : setup.status === 'error' ? (
        <>
          <Message tone="error">Could not load breeds and sheds.</Message>
          <AppButton
            label={setup.verify ? 'Verify account' : 'Retry loading setup'}
            pending={refreshing}
            onPress={
              setup.verify
                ? () => void onVerify().then(reloadSetup)
                : reloadSetup
            }
            variant="secondary"
          />
        </>
      ) : !breeds.length || !sheds.length ? (
        <>
          <Message>{`Ask an administrator to add ${!breeds.length && !sheds.length ? 'a breed and a shed' : !breeds.length ? 'a breed' : 'a shed'} in Fieldbook settings.`}</Message>
          <AppButton
            label="Reload setup"
            onPress={reloadSetup}
            variant="secondary"
          />
        </>
      ) : accessChanged ? (
        <>
          <Message tone="error">
            Your permissions changed. Remove the restricted details to continue
            this arrival.
          </Message>
          <AppButton
            label="Remove restricted details"
            disabled={refreshing}
            onPress={() => {
              if (!canIncludeChicks) setSuppliers(null);
              edit({
                ...(!canSetInitialStage ? { stage: '', customStage: '' } : {}),
                ...(!canIncludeChicks ? { purchase: undefined } : {}),
              });
            }}
          />
        </>
      ) : (
        <>
          <FormField
            label="Batch code"
            autoCapitalize="characters"
            maxLength={120}
            value={draft.batchCode}
            editable={!locked}
            error={issues.batchCode}
            onChangeText={(batchCode) => edit({ batchCode })}
          />
          <ChoiceField
            label="Breed"
            value={draft.breedId}
            options={breeds}
            placeholder="Choose breed"
            disabled={locked}
            onChange={(breedId) => edit({ breedId })}
            error={issues.breedId}
          />
          {canSetInitialStage && (
            <>
              <ChoiceField
                label="Initial stage"
                value={draft.stage}
                options={stages}
                placeholder="Leave unset"
                disabled={locked}
                onChange={(stage) =>
                  edit({ stage: stage as FlockArrivalDraft['stage'] })
                }
              />
              {draft.stage === 'Custom' && (
                <FormField
                  label="Custom stage name"
                  maxLength={120}
                  editable={!locked}
                  value={draft.customStage}
                  error={issues.initialStage}
                  onChangeText={(customStage) => edit({ customStage })}
                />
              )}
            </>
          )}
          <DateField
            label="Arrival date"
            value={draft.arrivalDate}
            disabled={locked}
            error={issues.arrivalDate}
            onChange={(arrivalDate) => edit({ arrivalDate })}
          />
          <FormField
            label="Age at arrival"
            keyboardType="number-pad"
            maxLength={10}
            value={draft.ageAtArrival}
            editable={!locked}
            error={issues.ageAtArrival}
            onChangeText={(ageAtArrival) => edit({ ageAtArrival })}
          />
          <View style={styles.field}>
            <Text style={styles.label}>Age unit</Text>
            <View style={styles.actions}>
              {(['days', 'weeks'] as const).map((ageUnit) => (
                <AppButton
                  key={ageUnit}
                  label={ageUnit === 'days' ? 'Days' : 'Weeks'}
                  selected={draft.ageUnit === ageUnit}
                  disabled={locked}
                  onPress={() => edit({ ageUnit })}
                  variant={draft.ageUnit === ageUnit ? 'primary' : 'secondary'}
                />
              ))}
            </View>
          </View>
          <FormField
            label="Birds housed"
            keyboardType="number-pad"
            maxLength={10}
            value={draft.birdsHoused}
            editable={!locked}
            error={issues.birdsHoused}
            onChangeText={(birdsHoused) => edit({ birdsHoused })}
          />
          <Text accessibilityRole="header" style={styles.label}>
            Initial shed placements
          </Text>
          <MetricTile
            label="Shed placement"
            value={
              allocation
                ? `${counts.format(allocation.allocated)} placed · ${counts.format(Math.abs(allocation.remaining))} ${allocation.remaining < 0 ? 'over total' : 'remaining'}`
                : 'Check bird quantities'
            }
            tone={allocation && allocation.remaining !== 0 ? 'gold' : 'green'}
            live
          />
          {draft.placements.map((row, index) => {
            const name = sheds.find(({ id }) => id === row.shedId)?.name;
            const remaining = remainingForPlacement(draft, row);
            const options = sheds.filter(
              (shed) =>
                !draft.placements.some(
                  (other) =>
                    other.rowId !== row.rowId && other.shedId === shed.id,
                ),
            );
            return (
              <View key={row.rowId} style={styles.card}>
                <ChoiceField
                  label={'Placement ' + (index + 1) + ' shed'}
                  value={row.shedId}
                  options={options}
                  placeholder="Choose shed"
                  disabled={locked}
                  onChange={(shedId) => editPlacement(row.rowId, { shedId })}
                  error={issues['placements.' + index + '.shedId']}
                />
                <FormField
                  label="Birds placed"
                  testID={`placement-count-${row.rowId}`}
                  accessibilityLabel={`Birds placed in ${name ?? `placement ${index + 1}`}`}
                  keyboardType="number-pad"
                  maxLength={10}
                  value={row.birdCount}
                  editable={!locked}
                  error={issues[`placements.${index}.birdCount`]}
                  onChangeText={(birdCount) =>
                    editPlacement(row.rowId, { birdCount })
                  }
                />
                {remaining !== null && (
                  <AppButton
                    label={
                      'Place remaining ' + counts.format(remaining) + ' birds'
                    }
                    disabled={locked}
                    variant="secondary"
                    onPress={() =>
                      editPlacement(row.rowId, { birdCount: String(remaining) })
                    }
                  />
                )}
                {draft.placements.length > 1 && (
                  <AppButton
                    label="Remove placement"
                    accessibilityLabel={`Remove placement ${index + 1}`}
                    disabled={locked}
                    variant="secondary"
                    onPress={() =>
                      edit({
                        placements: draft.placements.filter(
                          ({ rowId }) => rowId !== row.rowId,
                        ),
                      })
                    }
                  />
                )}
              </View>
            );
          })}
          {draft.placements.length < sheds.length && (
            <AppButton
              label="Add shed placement"
              disabled={locked}
              onPress={() =>
                edit({
                  placements: [
                    ...draft.placements,
                    { rowId: randomUUID(), shedId: '', birdCount: '' },
                  ],
                })
              }
              variant="secondary"
            />
          )}
          {issues.placements && (
            <Message tone="error">{issues.placements}</Message>
          )}
          {canIncludeChicks && (
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.label}>
                Chick purchase
              </Text>
              {!purchase ? (
                <AppButton
                  label="Include chick purchase"
                  variant="secondary"
                  disabled={locked}
                  onPress={() => {
                    setSuppliers(null);
                    edit({
                      purchase: {
                        supplierId: '',
                        purchasedOn: draft.arrivalDate,
                        purchaseCost: '',
                      },
                    });
                  }}
                />
              ) : (
                <>
                  <Text style={styles.body}>
                    This purchase and the placements will be saved together.
                  </Text>
                  {!suppliers ? (
                    <Text accessibilityLiveRegion="polite" style={styles.body}>
                      Loading suppliers…
                    </Text>
                  ) : !supplierOptions.length ? (
                    <>
                      <Message tone="error">
                        {suppliers === 'error'
                          ? 'Could not load suppliers. Check your connection and purchase access.'
                          : 'No suppliers available. Ask an administrator to add one.'}
                      </Message>
                      <AppButton
                        label="Reload suppliers"
                        variant="secondary"
                        disabled={locked}
                        onPress={() => {
                          setSuppliers(null);
                          setSupplierAttempt((n) => n + 1);
                        }}
                      />
                    </>
                  ) : (
                    <ChoiceField
                      label="Chick supplier"
                      value={purchase.supplierId}
                      options={supplierOptions}
                      placeholder="Choose supplier"
                      onChange={(supplierId) =>
                        edit({ purchase: { ...purchase, supplierId } })
                      }
                      disabled={locked}
                      error={issues['purchase.supplierId']}
                    />
                  )}
                  <DateField
                    label="Purchase date"
                    value={purchase.purchasedOn}
                    onChange={(purchasedOn) =>
                      edit({ purchase: { ...purchase, purchasedOn } })
                    }
                    disabled={locked}
                    error={issues['purchase.purchasedOn']}
                  />
                  <FormField
                    label="Total purchase cost (₹)"
                    keyboardType="decimal-pad"
                    maxLength={40}
                    value={purchase.purchaseCost}
                    onChangeText={(purchaseCost) =>
                      edit({ purchase: { ...purchase, purchaseCost } })
                    }
                    editable={!locked}
                    error={issues['purchase.purchaseCost']}
                  />
                  <AppButton
                    label="Remove purchase from draft"
                    variant="secondary"
                    disabled={locked}
                    onPress={() => {
                      setSuppliers(null);
                      edit({ purchase: undefined });
                    }}
                  />
                </>
              )}
            </View>
          )}
          {saveError && <Message tone="error">{saveError}</Message>}
          <AppButton
            label={purchase ? 'Register flock with purchase' : 'Register flock'}
            pending={pending}
            disabled={refreshing || (!!purchase && !supplierOptions.length)}
            onPress={() => void save()}
          />
        </>
      )}
    </TaskScreen>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  body: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  field: { gap: 7 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: {
    ...panel,
    gap: 10,
  },
});
