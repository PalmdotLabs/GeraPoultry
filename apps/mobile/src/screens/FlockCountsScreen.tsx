import { CheckpointError } from '../farm/operation-recovery';
import { TaskScreen } from '../components/TaskScreen';
import { birdPreview } from '../farm/bird-preview';
import { isDefiniteRejection, withSubmissionTimeout } from '../farm/submission';
import { MetricTile } from '../components/MetricTile';
import { randomUUID } from 'expo-crypto';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { ApiClientError, type ApiClient } from '@poultry/api-client';
import {
  recordFlockMortalityRequestSchema,
  recordFlockMovementRequestSchema,
  type FlockList,
  type FlockLiveCounts,
  type RecordFlockMortalityRequest,
  type RecordFlockMovementRequest,
} from '@poultry/validation';
import { AppButton } from '../components/AppButton';
import { DateField } from '../components/DateField';
import { FormField } from '../components/FormField';
import { Message } from '../components/Message';
import { farmDate } from '../farm/date';
import { colors, panel } from '../theme';
import { VaccinationScreen } from './VaccinationScreen';
import {
  FlockStageScreen,
  HenDayScreen,
  ChickPurchaseScreen,
} from './FlockRecords';

type Flock = FlockList['flocks'][number];
type EntryKind = 'mortality' | 'movement';
type EntryRequest = RecordFlockMortalityRequest | RecordFlockMovementRequest;
type MovementDetails = {
  batch: string;
  from: string;
  to: string;
  birds: string;
  date: string;
};
type Draft = {
  kind: EntryKind;
  shedId: string;
  date: string;
  count: string;
  remarks: string;
  destinationShedId: string;
};
const entryActions = {
  mortality: {
    title: 'Record bird loss',
    action: 'Record loss',
    receipt: 'Mortality recorded.',
  },
  movement: {
    title: 'Move birds',
    action: 'Move birds',
    receipt: 'Birds moved.',
  },
} as const;
type ReadResult =
  | { kind: 'flocks'; data: FlockList }
  | { kind: 'counts'; data: FlockLiveCounts }
  | { kind: 'error'; message: string; needsAccountCheck: boolean };
const pageSize = 15;
const formatCount = new Intl.NumberFormat('en-IN');
const fieldLabels = {
  date: 'Choose a valid date.',
  birdCount: 'Enter a positive whole number of birds.',
  remarks: 'Use up to 500 characters.',
  destinationShedId: 'Choose a destination shed different from the source.',
};

interface Props {
  preferredShedId?: string;
  returnTo?: string;
  apiClient: ApiClient;
  canReadSetup: boolean;
  entryKind?: EntryKind;
  canRecord: boolean;
  canMove: boolean;
  canChangeStage: boolean;
  canReadHenDay: boolean;
  canLinkChicks: boolean;
  canRecordVaccinations: boolean;
  refreshing: boolean;
  refreshError: string | null;
  onClose: () => void;
  onVerify: () => Promise<void>;
}

export function FlockCountsScreen({
  preferredShedId,
  returnTo = 'Overview',
  apiClient,
  canReadSetup,
  entryKind,
  canRecord,
  canMove,
  canChangeStage,
  canReadHenDay,
  canLinkChicks,
  canRecordVaccinations,
  refreshing,
  refreshError,
  onClose,
  onVerify,
}: Props) {
  const [page, setPage] = useState(1);
  const [vaccinationsOpen, setVaccinationsOpen] = useState(false);
  const [recordView, setRecordView] = useState<
    'stages' | 'purchase' | { shedId: string } | null
  >(null);
  if (
    (recordView === 'purchase' && !canLinkChicks) ||
    (recordView && typeof recordView === 'object' && !canReadHenDay)
  )
    setRecordView(null);
  const [flock, setFlock] = useState<Flock | null>(null);
  const [result, setResult] = useState<ReadResult | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [shedLookup, setShedLookup] = useState<
    Map<string, string> | 'error' | null
  >(null);
  const [shedLoadAttempt, setShedLoadAttempt] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [pickingDestination, setPickingDestination] = useState(false);
  const [issues, setIssues] = useState<Partial<typeof fieldLabels>>({});
  const [pending, setPending] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState<EntryRequest | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    id: string;
    kind: EntryKind;
    movement?: MovementDetails;
  } | null>(null);
  const posting = useRef(false);
  const flockId = flock?.id;
  const blocked = !!refreshError;

  useEffect(() => {
    if (blocked) return;
    const controller = new AbortController();
    const { signal } = controller;
    const request = flockId
      ? apiClient
          .getFlockLiveCounts(flockId, { signal })
          .then((data) => ({ kind: 'counts', data }) as const)
      : apiClient
          .listFlocks({ page, perPage: pageSize, signal })
          .then((data) => ({ kind: 'flocks', data }) as const);

    void request.then(
      (next) => {
        if (signal.aborted) return;
        if (next.kind === 'flocks') {
          const lastPage = Math.max(
            1,
            Math.ceil(next.data.total / next.data.perPage),
          );
          if (page > lastPage) {
            setPage(lastPage);
            return;
          }
        }
        setResult(next);
      },
      (error: unknown) => {
        if (signal.aborted) return;
        const status = error instanceof ApiClientError ? error.status : null;
        setResult({
          kind: 'error',
          message:
            status === 403
              ? 'Your account cannot view flock counts.'
              : flockId
                ? 'Could not load live bird counts.'
                : 'Could not load flocks.',
          needsAccountCheck: status === 401 || status === 403,
        });
      },
    );
    return () => controller.abort();
  }, [apiClient, blocked, flockId, loadAttempt, page]);

  useEffect(() => {
    if (!canReadSetup || blocked || !flockId) return;
    const controller = new AbortController();
    const { signal } = controller;
    void apiClient.listFarmSetup('sheds', { signal }).then(
      (sheds) => {
        if (signal.aborted) return;
        setShedLookup(new Map(sheds.map(({ id, name }) => [id, name])));
      },
      () => {
        if (signal.aborted) return;
        setShedLookup('error');
      },
    );
    return () => controller.abort();
  }, [apiClient, blocked, canReadSetup, flockId, shedLoadAttempt]);

  const placements = result?.kind === 'counts' ? result.data.placements : [];
  const count = placements.find(({ shedId }) => shedId === draft?.shedId);

  const moving = draft?.kind === 'movement';
  const canSubmit = moving ? canMove && canReadSetup : canRecord;
  const action = draft && entryActions[draft.kind];
  const shedNames =
    canReadSetup && shedLookup instanceof Map ? shedLookup : null;
  const destinations = shedNames
    ? [...shedNames].filter(([id]) => id !== draft?.shedId)
    : [];
  const destinationCount =
    moving &&
    draft?.destinationShedId &&
    shedNames?.has(draft.destinationShedId)
      ? (placements.find((p) => p.shedId === draft.destinationShedId)
          ?.liveBirdCount ?? 0)
      : undefined;
  const preview =
    count && draft && !unconfirmed
      ? birdPreview(draft.count, count.liveBirdCount, destinationCount)
      : null;
  const readyToPick = pickingDestination && canSubmit && !blocked;

  function shedLabel(id: string) {
    return shedNames?.get(id) ?? `Shed ref ${id.slice(0, 8)}`;
  }

  function reload() {
    setResult(null);
    setLoadAttempt((attempt) => attempt + 1);
  }

  function startDraft(kind: EntryKind, shedId: string) {
    setReceipt(null);
    setDraft({
      kind,
      shedId,
      date: farmDate(),
      count: '',
      remarks: '',
      destinationShedId: '',
    });
  }

  function closeDraft() {
    setDraft(null);
    setPickingDestination(false);
    setUnconfirmed(null);
    setSaveError(null);
    setIssues({});
  }

  function back() {
    if (posting.current) return;
    if (pickingDestination) {
      setPickingDestination(false);
      return;
    }
    if (draft) {
      if (
        unconfirmed ||
        draft.count ||
        draft.remarks ||
        draft.destinationShedId ||
        draft.date !== farmDate()
      ) {
        Alert.alert(
          unconfirmed
            ? 'Leave an unconfirmed submission?'
            : 'Discard this draft?',
          unconfirmed
            ? 'The entry may already be saved. Review the original submission from the home screen before entering it again.'
            : 'The details you entered will be lost.',
          [
            { text: 'Keep working', style: 'cancel' },
            {
              text: unconfirmed ? 'Leave' : 'Discard draft',
              style: 'destructive',
              onPress: () => {
                closeDraft();
                reload();
              },
            },
          ],
        );
      } else {
        closeDraft();
      }
      return;
    }
    if (flock) {
      setReceipt(null);
      setResult(null);
      setFlock(null);
      return;
    }
    onClose();
  }

  function edit(
    fields: Partial<
      Pick<Draft, 'date' | 'count' | 'remarks' | 'destinationShedId'>
    >,
  ) {
    setDraft((previous) => previous && { ...previous, ...fields });
    setIssues({});
    setSaveError(null);
  }

  async function record() {
    if (
      posting.current ||
      !draft ||
      !flockId ||
      !canSubmit ||
      blocked ||
      refreshing
    )
      return;
    let request = unconfirmed;
    if (!request) {
      if (!count) return;
      const quantity = draft.count.trim();
      const amounts = {
        birdCount: /^\d+$/.test(quantity) ? Number(quantity) : NaN,
        submissionId: randomUUID(),
      };
      const parsed = moving
        ? recordFlockMovementRequestSchema.safeParse({
            ...amounts,
            sourceShedId: draft.shedId,
            destinationShedId: draft.destinationShedId,
            movementDate: draft.date,
          })
        : recordFlockMortalityRequestSchema.safeParse({
            ...amounts,
            shedId: draft.shedId,
            recordedDate: draft.date,
            remarks: draft.remarks,
          });
      if (!parsed.success) {
        const errors: Partial<typeof fieldLabels> = {};
        for (const { path } of parsed.error.issues) {
          const field = path[0];
          if (field === 'recordedDate' || field === 'movementDate') {
            errors.date = fieldLabels.date;
          } else if (
            field === 'birdCount' ||
            field === 'remarks' ||
            field === 'destinationShedId'
          ) {
            errors[field] = fieldLabels[field];
          }
        }
        setIssues(errors);
        setSaveError('Check the highlighted fields.');
        return;
      }
      if (moving && !shedNames?.has(draft.destinationShedId)) {
        setIssues({
          destinationShedId: 'Choose an available destination shed.',
        });
        return;
      }
      request = parsed.data;
    }

    posting.current = true;
    setPending(true);
    setSaveError(null);
    try {
      const entry = request;
      const saved = await withSubmissionTimeout((signal) =>
        'sourceShedId' in entry
          ? apiClient.recordFlockMovement(flockId, entry, { signal })
          : apiClient.recordFlockMortality(flockId, entry, { signal }),
      );
      closeDraft();
      setReceipt({
        id: saved.id,
        kind: draft.kind,
        movement:
          'sourceShedId' in request
            ? {
                batch: flock?.batchCode ?? '',
                from: shedLabel(request.sourceShedId),
                to: shedLabel(request.destinationShedId),
                birds: formatCount.format(request.birdCount),
                date: request.movementDate,
              }
            : undefined,
      });
      reload();
    } catch (error) {
      if (error instanceof CheckpointError) {
        setSaveError(error.message);
      } else if (!isDefiniteRejection(error)) {
        setUnconfirmed(request);
        setSaveError(
          'Could not confirm the save. Retry the same submission when connected.',
        );
      } else if (error.status === 401 || error.status === 403) {
        setSaveError(
          'Your account could not save this entry. Verify your access and try again.',
        );
        void onVerify();
      } else {
        const conflictMessage = moving
          ? error.message
          : 'The entry conflicts with the current record. Review the updated count before trying again.';
        setSaveError(
          error.status === 409
            ? conflictMessage
            : 'The server rejected this entry. Check the details or contact your administrator.',
        );
        if (error.status === 409) reload();
      }
    } finally {
      posting.current = false;
      setPending(false);
    }
  }

  if (flock && recordView) {
    const props = {
      apiClient,
      flock,
      refreshing,
      refreshError,
      onVerify,
      onClose: () => setRecordView(null),
    };
    if (recordView === 'stages')
      return <FlockStageScreen {...props} canChange={canChangeStage} />;
    if (recordView === 'purchase' && canLinkChicks)
      return <ChickPurchaseScreen {...props} />;
    if (typeof recordView === 'object' && canReadHenDay)
      return (
        <HenDayScreen
          {...props}
          shed={{ id: recordView.shedId, name: shedLabel(recordView.shedId) }}
        />
      );
  }
  if (vaccinationsOpen && flock) {
    return (
      <VaccinationScreen
        apiClient={apiClient}
        flock={flock}
        canRecord={canRecordVaccinations}
        refreshError={refreshError}
        refreshing={refreshing}
        onClose={() => setVaccinationsOpen(false)}
        onVerify={onVerify}
      />
    );
  }

  return (
    <TaskScreen
      key={
        readyToPick ? 'choose-destination' : (draft?.shedId ?? flockId ?? page)
      }
      title={
        readyToPick
          ? 'Destination shed'
          : (action?.title ??
            (entryKind
              ? flock
                ? entryKind === 'movement'
                  ? 'Choose source shed'
                  : 'Choose shed'
                : 'Choose flock'
              : (flock?.batchCode ?? 'Flocks')))
      }
      onBack={back}
      backLabel={
        readyToPick
          ? 'Back to movement'
          : draft
            ? entryKind
              ? 'Back to sheds'
              : 'Back to flock counts'
            : flock
              ? 'Back to flocks'
              : entryKind
                ? 'Back to Work'
                : 'Back to ' + returnTo
      }
      disabled={pending}
      errors={draft && !readyToPick && !refreshError ? issues : undefined}
    >
      {refreshError ? (
        <>
          <Message tone="error">{refreshError}</Message>
          <AppButton
            label="Verify account"
            pending={refreshing}
            onPress={() => void onVerify()}
          />
        </>
      ) : readyToPick ? (
        destinations.length ? (
          destinations.map(([id, name]) => (
            <AppButton
              key={id}
              label={name}
              disabled={refreshing}
              selected={draft?.destinationShedId === id}
              variant={
                draft?.destinationShedId === id ? 'primary' : 'secondary'
              }
              onPress={() => {
                edit({ destinationShedId: id });
                setPickingDestination(false);
              }}
            />
          ))
        ) : (
          <Message>No destination sheds are available.</Message>
        )
      ) : draft ? (
        <>
          <Text style={styles.label}>
            {flock?.batchCode} · {moving ? 'From ' : ''}
            {shedLabel(draft.shedId)}
          </Text>
          {count && (
            <Text style={styles.body}>
              {formatCount.format(count.liveBirdCount)} live birds
            </Text>
          )}
          {!canSubmit ? (
            <Message tone="error">Your account cannot save this entry.</Message>
          ) : unconfirmed ? (
            !moving && (
              <Text style={styles.body}>
                {draft.date} · {formatCount.format(unconfirmed.birdCount)} birds
                lost
              </Text>
            )
          ) : (
            <>
              {moving && (
                <View style={styles.field}>
                  <Text style={styles.label}>Destination shed</Text>
                  <AppButton
                    label={
                      shedNames?.get(draft.destinationShedId) ??
                      'Choose destination shed'
                    }
                    accessibilityLabel={`Destination shed, ${shedNames?.get(draft.destinationShedId) ?? 'choose'}`}
                    onPress={() => setPickingDestination(true)}
                    disabled={pending || refreshing || !destinations.length}
                    variant="secondary"
                  />
                  {issues.destinationShedId && (
                    <Message tone="error">{issues.destinationShedId}</Message>
                  )}
                  {shedLookup === 'error' && (
                    <>
                      <Message tone="error">
                        Could not load destination sheds.
                      </Message>
                      <AppButton
                        label="Retry loading sheds"
                        onPress={() => {
                          setShedLookup(null);
                          setShedLoadAttempt((attempt) => attempt + 1);
                        }}
                        variant="secondary"
                      />
                    </>
                  )}
                  {shedLookup === null && (
                    <Text style={styles.body}>Loading destination sheds…</Text>
                  )}
                  {shedNames && destinations.length === 0 && (
                    <Message>
                      Ask an administrator to add another shed in Fieldbook
                      settings.
                    </Message>
                  )}
                </View>
              )}
              <DateField
                label={moving ? 'Movement date' : 'Loss date'}
                disabled={pending || refreshing}
                value={draft.date}
                error={issues.date}
                onChange={(date) => edit({ date })}
              />
              <FormField
                label={moving ? 'Birds to move' : 'Birds lost'}
                keyboardType="number-pad"
                maxLength={10}
                editable={!pending && !refreshing}
                value={draft.count}
                error={issues.birdCount}
                onChangeText={(value) => edit({ count: value })}
              />
              {count &&
                preview &&
                (preview.kind === 'shortage' ? (
                  <Message tone="error">{`Only ${formatCount.format(preview.available)} birds were available at the last check. The server checks again on save.`}</Message>
                ) : (
                  <View style={styles.field} accessibilityLiveRegion="polite">
                    <Text style={styles.label}>
                      Expected counts after saving
                    </Text>
                    <Text style={styles.body}>
                      {shedLabel(draft.shedId)} ·{' '}
                      {formatCount.format(count.liveBirdCount)} →{' '}
                      {formatCount.format(preview.sourceAfter)}
                    </Text>
                    {destinationCount !== undefined &&
                      preview.destinationAfter !== undefined && (
                        <Text style={styles.body}>
                          {shedLabel(draft.destinationShedId)} ·{' '}
                          {formatCount.format(destinationCount)} →{' '}
                          {formatCount.format(preview.destinationAfter)}
                        </Text>
                      )}
                  </View>
                ))}
              {!moving && (
                <FormField
                  label="Remarks (optional)"
                  multiline
                  maxLength={500}
                  editable={!pending && !refreshing}
                  value={draft.remarks}
                  error={issues.remarks}
                  onChangeText={(remarks) => edit({ remarks })}
                />
              )}
              {!count &&
                (result?.kind === 'error' ? (
                  <AppButton
                    label="Retry loading counts"
                    onPress={reload}
                    variant="secondary"
                  />
                ) : result === null ? (
                  <ActivityIndicator color={colors.greenDark} />
                ) : (
                  <Message tone="error">
                    This shed is unavailable. Return to the flock to select a
                    shed.
                  </Message>
                ))}
            </>
          )}
          {saveError && <Message tone="error">{saveError}</Message>}
          {moving && canSubmit && (
            <BirdMovementSummary
              details={{
                batch: flock?.batchCode ?? '',
                from: shedLabel(draft.shedId),
                to: draft.destinationShedId
                  ? shedLabel(draft.destinationShedId)
                  : 'Choose destination shed',
                birds: unconfirmed
                  ? formatCount.format(unconfirmed.birdCount)
                  : draft.count.trim(),
                date: draft.date,
              }}
            />
          )}
          {canSubmit && action && (
            <AppButton
              label={
                unconfirmed
                  ? 'Retry submission'
                  : moving
                    ? 'Save bird movement'
                    : action.action
              }
              pending={pending}
              disabled={
                refreshing ||
                (!unconfirmed && (!count || (moving && !destinations.length)))
              }
              onPress={() => void record()}
            />
          )}
        </>
      ) : (
        <>
          {receipt && (
            <>
              <Message tone="success">
                {entryActions[receipt.kind].receipt}
              </Message>
              {receipt.movement && (
                <BirdMovementSummary details={receipt.movement} />
              )}
              <Text selectable style={styles.body}>
                Reference {receipt.id}
              </Text>
            </>
          )}
          {!result && (
            <>
              <ActivityIndicator color={colors.greenDark} />
              <Text accessibilityLiveRegion="polite" style={styles.body}>
                {flock ? 'Loading live bird counts…' : 'Loading flocks…'}
              </Text>
            </>
          )}
          {result?.kind === 'error' && (
            <>
              <Message tone="error">{result.message}</Message>
              {result.needsAccountCheck ? (
                <AppButton
                  label="Verify account"
                  onPress={() => {
                    void onVerify().then(reload);
                  }}
                  pending={refreshing}
                  variant="secondary"
                />
              ) : (
                <AppButton label="Retry" onPress={reload} variant="secondary" />
              )}
            </>
          )}
          {result?.kind === 'flocks' && (
            <>
              {result.data.flocks.length === 0 && (
                <Message>No flocks registered yet.</Message>
              )}
              {result.data.flocks.map((item) => (
                <AppButton
                  key={item.id}
                  label={item.batchCode}
                  disabled={refreshing}
                  onPress={() => {
                    setResult(null);
                    setFlock(item);
                  }}
                  variant="secondary"
                />
              ))}
              {page > 1 && (
                <AppButton
                  label="Previous page"
                  onPress={() => {
                    setResult(null);
                    setPage(page - 1);
                  }}
                  variant="secondary"
                />
              )}
              {page * result.data.perPage < result.data.total && (
                <AppButton
                  label="Next page"
                  onPress={() => {
                    setResult(null);
                    setPage(page + 1);
                  }}
                  variant="secondary"
                />
              )}
            </>
          )}
          {result?.kind === 'counts' && entryKind && (
            <>
              <Text style={styles.body}>{flock?.batchCode}</Text>
              {!placements.some(({ liveBirdCount }) => liveBirdCount > 0) && (
                <Message>No sheds with live birds in this flock.</Message>
              )}
              {placements
                .filter(({ liveBirdCount }) => liveBirdCount > 0)
                .sort(
                  (a, b) =>
                    Number(b.shedId === preferredShedId) -
                    Number(a.shedId === preferredShedId),
                )
                .map(({ shedId, liveBirdCount }) => (
                  <AppButton
                    key={shedId}
                    label={
                      shedLabel(shedId) +
                      ' · ' +
                      formatCount.format(liveBirdCount) +
                      ' live birds'
                    }
                    disabled={refreshing}
                    variant={
                      shedId === preferredShedId ? 'primary' : 'secondary'
                    }
                    onPress={() => startDraft(entryKind, shedId)}
                  />
                ))}
            </>
          )}
          {result?.kind === 'counts' && !entryKind && (
            <>
              <MetricTile
                label={`Live birds across ${placements.length} ${placements.length === 1 ? 'shed' : 'sheds'}`}
                value={formatCount.format(
                  placements.reduce(
                    (sum, placement) => sum + placement.liveBirdCount,
                    0,
                  ),
                )}
              />
              {placements.map(({ shedId, initialBirdCount, liveBirdCount }) => (
                <View key={shedId} style={styles.card}>
                  <Text style={styles.label}>{shedLabel(shedId)}</Text>
                  <View style={styles.metrics}>
                    <MetricTile
                      label="Live birds"
                      value={formatCount.format(liveBirdCount)}
                    />
                    <MetricTile
                      label="Originally placed"
                      value={formatCount.format(initialBirdCount)}
                      tone="blue"
                    />
                  </View>
                  {canReadHenDay && (
                    <AppButton
                      label="Hen-day production"
                      accessibilityLabel={
                        'Hen-day production in ' + shedLabel(shedId)
                      }
                      disabled={refreshing}
                      variant="secondary"
                      onPress={() => setRecordView({ shedId })}
                    />
                  )}
                  {canRecord && liveBirdCount > 0 && (
                    <AppButton
                      label="Record loss"
                      accessibilityLabel={`Record loss in ${shedLabel(shedId)}`}
                      disabled={refreshing}
                      variant="secondary"
                      onPress={() => startDraft('mortality', shedId)}
                    />
                  )}
                  {canMove && canReadSetup && liveBirdCount > 0 && (
                    <AppButton
                      label="Move birds"
                      accessibilityLabel={`Move birds from ${shedLabel(shedId)}`}
                      disabled={refreshing}
                      variant="secondary"
                      onPress={() => startDraft('movement', shedId)}
                    />
                  )}
                </View>
              ))}
              <AppButton
                label="Flock stages"
                disabled={refreshing}
                variant="secondary"
                onPress={() => setRecordView('stages')}
              />
              {canLinkChicks && (
                <AppButton
                  label="Link chick purchase"
                  disabled={refreshing}
                  variant="secondary"
                  onPress={() => setRecordView('purchase')}
                />
              )}
              <AppButton
                label="Vaccinations"
                onPress={() => setVaccinationsOpen(true)}
                disabled={refreshing}
                variant="secondary"
              />
              <AppButton
                label="Refresh counts"
                onPress={reload}
                disabled={refreshing}
                variant="secondary"
              />
            </>
          )}
        </>
      )}
    </TaskScreen>
  );
}

function BirdMovementSummary({ details }: { details: MovementDetails }) {
  return (
    <View style={styles.movementSummary}>
      <Text style={styles.body}>
        {details.batch} · {details.date}
      </Text>
      <Text style={styles.route}>From {details.from}</Text>
      <Text style={styles.route}>To {details.to}</Text>
      <Text style={styles.label}>
        {details.birds ? `${details.birds} birds` : 'Enter bird count'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.ink, fontSize: 18, fontWeight: '600' },
  body: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  field: { gap: 7 },
  movementSummary: { ...panel, backgroundColor: colors.greenWash, gap: 4 },
  route: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: {
    ...panel,
    gap: 10,
  },
});
