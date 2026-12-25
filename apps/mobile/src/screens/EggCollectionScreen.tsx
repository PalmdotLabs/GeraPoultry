import { ChoiceField } from '../components/ChoiceField';
import { TaskScreen } from '../components/TaskScreen';
import { eggRecovery } from './egg-store';
import { randomUUID } from 'expo-crypto';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { ApiClientError, type ApiClient } from '@poultry/api-client';
import {
  countCollectedEggs,
  eggsPerTray,
  type FarmSetupRecord,
  collectionFlocksForShed,
  type CollectionFlock,
  type RecordEggCollectionRequest,
} from '@poultry/validation';
import { AppButton } from '../components/AppButton';
import { DateField } from '../components/DateField';
import { FormField } from '../components/FormField';
import { Message } from '../components/Message';
import { colors, panel } from '../theme';
import {
  draftEggTotal,
  chooseCollectionShed,
  eggQualities,
  newCollectionDraft,
  nextGradeDraft,
  parseEggCollectionDraft,
  type EggQuality,
  type QuantityField,
} from './egg-collection-draft';

type Choice = { id: string; name: string };
type Picker = 'shedId' | 'gradeId' | 'flockId';

const pickerLabels: Record<Picker, string> = {
  shedId: 'Shed',
  gradeId: 'Egg grade',
  flockId: 'Flock attribution',
};
const detailErrors: Record<string, string> = {
  collectionDate: 'Choose a valid collection date.',
  shift: 'Enter the shift.',
  shedId: 'Choose a shed.',
  gradeId: 'Choose an egg grade.',
  flockId: 'Choose a flock again or record against the shed.',
};
const quantityFields = [
  { key: 'trays', label: 'Trays' },
  { key: 'looseEggs', label: 'Loose eggs' },
] as const;

interface Props {
  initialShedId?: string;
  returnTo?: string;
  owner: string;
  apiClient: ApiClient;
  canReadFlocks: boolean;
  onClose: () => void;
  onViewRecords?: () => void;
  onVerify: () => void;
  refreshError: string | null;
  refreshing: boolean;
}

export function EggCollectionScreen({
  initialShedId = '',
  returnTo = 'Work',
  owner,
  apiClient,
  canReadFlocks,
  onClose,
  onViewRecords,
  onVerify,
  refreshError,
  refreshing,
}: Props) {
  const [draft, setDraft] = useState(() => ({
    ...newCollectionDraft(),
    shedId: initialShedId,
  }));
  const [local, setLocal] = useState<
    | 'Loading'
    | 'Unreadable'
    | 'Ready'
    | 'Draft'
    | 'Failed'
    | 'Saving'
    | 'Unsaved'
  >('Loading');
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  const [cleanupFailed, setCleanupFailed] = useState(false);
  const active = useRef(false);
  const version = useRef(0);
  const [setup, setSetup] = useState<{
    sheds: FarmSetupRecord[];
    grades: FarmSetupRecord[];
  } | null>(null);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [setupRetry, setSetupRetry] = useState(0);
  const [flocks, setFlocks] = useState<CollectionFlock[] | null>(null);
  const [flockError, setFlockError] = useState(false);
  const [flockRetry, setFlockRetry] = useState(0);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [unconfirmed, setUnconfirmed] =
    useState<RecordEggCollectionRequest | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    id: string;
    total: number;
    date: string;
    shift: string;
    shed: string;
    submissionId: string;
    shedId: string;
    flock: string;
    grade: string;
  } | null>(null);
  const posting = useRef(false);
  const needsVerification = !!refreshError;

  useEffect(() => {
    active.current = true;
    let cancelled = false;
    void eggRecovery.read(owner).then(
      (entry) => {
        if (cancelled) return;
        if (entry?.status === 'Unconfirmed') {
          setUnconfirmed(entry.request);
          setLocal('Ready');
        } else if (entry) {
          setDraft(entry.draft);
          setLocal(entry.status);
        } else setLocal('Ready');
      },
      () => {
        if (!cancelled) setLocal('Unreadable');
      },
    );
    return () => {
      cancelled = true;
      active.current = false;
    };
  }, [owner, restoreAttempt]);
  useEffect(() => {
    if (needsVerification) return;
    const controller = new AbortController();
    const options = { signal: controller.signal };
    void Promise.all([
      apiClient.listFarmSetup('sheds', options),
      apiClient.listFarmSetup('egg-grades', options),
    ]).then(
      ([sheds, grades]) => {
        if (options.signal.aborted) return;
        setSetupError(null);
        setSetup({ sheds, grades });
      },
      (error: unknown) => {
        if (options.signal.aborted) return;
        if (
          error instanceof ApiClientError &&
          (error.status === 401 || error.status === 403)
        )
          onVerify();
        setSetupError('Could not load sheds and grades. Try again.');
      },
    );
    return () => controller.abort();
  }, [apiClient, needsVerification, setupRetry, onVerify]);

  const shedId = draft.shedId;
  const hasShed = !!shedId;
  useEffect(() => {
    if (!canReadFlocks || needsVerification || !hasShed) return;
    const controller = new AbortController();
    void apiClient.listCollectionFlocks({ signal: controller.signal }).then(
      (records) => {
        if (controller.signal.aborted) return;
        setFlockError(false);
        setFlocks(records);
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        if (
          error instanceof ApiClientError &&
          (error.status === 401 || error.status === 403)
        )
          onVerify();
        setFlocks(null);
        setFlockError(true);
      },
    );
    return () => controller.abort();
  }, [
    apiClient,
    canReadFlocks,
    needsVerification,
    hasShed,
    flockRetry,
    onVerify,
  ]);

  function back() {
    if (posting.current) return;
    if (local === 'Saving') return;
    if (local === 'Unsaved' && !receipt && !unconfirmed) {
      Alert.alert(
        'Leave unsaved changes?',
        'Your latest edits could not be stored on this device.',
        [
          { text: 'Keep working', style: 'cancel' },
          { text: 'Leave', style: 'destructive', onPress: onClose },
        ],
      );
      return;
    }
    onClose();
  }

  function discard() {
    Alert.alert(
      'Discard this draft?',
      'Only the unfinished collection on this device will be removed.',
      [
        { text: 'Keep working', style: 'cancel' },
        {
          text: 'Discard draft',
          style: 'destructive',
          onPress: () => {
            if (posting.current || !active.current) return;
            posting.current = true;
            setPending(true);
            void eggRecovery.clear(owner).then(onClose, () => {
              posting.current = false;
              setPending(false);
              setSaveError('Could not remove the draft. Try again.');
            });
          },
        },
      ],
    );
  }

  function retrySetup() {
    setSetup(null);
    setSetupError(null);
    setSetupRetry((previous) => previous + 1);
  }

  function edit(next: typeof draft) {
    if (posting.current || unconfirmed || !active.current) return;
    setDraft(next);
    const change = ++version.current;
    setLocal('Saving');
    void eggRecovery.save(owner, next).then(
      () => {
        if (version.current === change) setLocal('Draft');
      },
      () => {
        if (version.current === change) setLocal('Unsaved');
      },
    );
    setFieldErrors({});
    setSaveError(null);
  }

  function editQuantity(
    quality: EggQuality,
    field: QuantityField,
    value: string,
  ) {
    edit({
      ...draft,
      quantities: {
        ...draft.quantities,
        [quality]: { ...draft.quantities[quality], [field]: value },
      },
    });
  }

  async function submit(confirmZero = false) {
    if (!active.current || posting.current || refreshing || needsVerification)
      return;
    let request = unconfirmed;
    if (!request) {
      if (canReadFlocks && shedId && !flocks && !flockError) {
        setSaveError('Wait for the flock list before saving.');
        return;
      }
      if (
        (canReadFlocks &&
          (choices.flockId.length > 1 || flockError) &&
          !draft.flockId) ||
        (!canReadFlocks && draft.flockId && draft.flockId !== 'shed')
      ) {
        setFieldErrors({ flockId: 'Choose a flock or select shed only.' });
        setSaveError(
          canReadFlocks
            ? 'Choose a flock or select shed only.'
            : 'Flock access changed. Review this draft before recording against the shed.',
        );
        return;
      }
      const input = parseEggCollectionDraft(draft, randomUUID());
      if (!input.success) {
        const errors: Record<string, string> = {};
        for (const issue of input.error.issues) {
          const field = String(issue.path[0]);
          errors[field] =
            detailErrors[field] ??
            'Enter whole, non-negative quantities within the supported range.';
        }
        setFieldErrors(errors);
        setSaveError('Check the highlighted fields.');
        return;
      }
      const unavailable = (['shedId', 'gradeId', 'flockId'] as const).find(
        (field) =>
          input.data[field] &&
          !choices[field].some(({ id }) => id === input.data[field]),
      );
      if (unavailable) {
        setFieldErrors({ [unavailable]: detailErrors[unavailable] });
        setSaveError('Check the highlighted fields.');
        return;
      }
      if (total === 0 && !confirmZero) {
        Alert.alert(
          'Record zero eggs?',
          'This marks a completed collection with no eggs. Leave it as a draft if you have not collected yet.',
          [
            { text: 'Keep editing', style: 'cancel' },
            { text: 'Record zero', onPress: () => void submit(true) },
          ],
        );
        return;
      }
      request = input.data;
    }

    posting.current = true;
    setPending(true);
    setSaveError(null);
    try {
      const result = await eggRecovery.submit(
        owner,
        draft,
        request,
        !!unconfirmed,
        apiClient,
        () => active.current,
      );
      if (!active.current) return;
      if (result.kind === 'storageError') {
        setSaveError(
          'Could not protect the submission. Nothing was sent. Reopen this collection and check device storage.',
        );
        return;
      }
      if (result.kind === 'unconfirmed') {
        setUnconfirmed(request);
        setSaveError(
          'Unconfirmed. Review and retry the same submission when connected.',
        );
        return;
      }
      if (result.kind === 'rejected') {
        if (!unconfirmed) setLocal('Failed');
        if (
          !unconfirmed &&
          result.error.issues.some(({ path }) => path[0] === 'flockId')
        ) {
          setSaveError(result.error.message);
          setFlocks(null);
          setFlockRetry((previous) => previous + 1);
          return;
        }
        const denied =
          result.error.status === 401 || result.error.status === 403;
        setSaveError(
          denied
            ? 'Check your account access before trying again.'
            : unconfirmed
              ? 'Still unconfirmed. Ask an administrator to check the reference.'
              : 'Save failed. Review the collection details and try again.',
        );
        if (denied) onVerify();
        return;
      }
      setLocal('Ready');
      setCleanupFailed(result.cleanupFailed);
      setUnconfirmed(null);
      setReceipt({
        id: result.id,
        date: request.collectionDate,
        shift: request.shift,
        submissionId: request.submissionId,
        shedId: request.shedId,
        flock: request.flockId ?? 'shed',
        shed:
          setup?.sheds.find(({ id }) => id === request.shedId)?.name ??
          request.shedId,
        grade:
          setup?.grades.find(({ id }) => id === request.gradeId)?.name ??
          request.gradeId,
        total: eggQualities.reduce(
          (sum, { key }) => sum + countCollectedEggs(request[key]),
          0,
        ),
      });
    } finally {
      posting.current = false;
      setPending(false);
    }
  }

  const {
    choices: eligible,
    unavailableFlock,
    noLayers,
  } = collectionFlocksForShed(
    canReadFlocks ? flocks : null,
    shedId,
    draft.flockId,
  );
  const choices: Record<Picker, Choice[]> = {
    shedId: setup?.sheds ?? [],
    gradeId: setup?.grades ?? [],
    flockId: [
      { id: 'shed', name: 'Shed only · exclude from flock lay rate' },
      ...eligible.map(({ id, batchCode }) => ({ id, name: batchCode })),
    ],
  };
  const locked = pending || refreshing;
  const total = draftEggTotal(draft);

  function choiceProps(field: Picker) {
    return {
      label: pickerLabels[field],
      value: draft[field],
      options: choices[field],
      disabled: locked,
      error: fieldErrors[field],
    };
  }

  const restoring = local === 'Loading' || local === 'Unreadable';
  const showingForm =
    !restoring &&
    !needsVerification &&
    !receipt &&
    !unconfirmed &&
    !setupError &&
    !!setup?.sheds.length &&
    !!setup.grades.length;

  return (
    <TaskScreen
      key={receipt ? 'saved' : unconfirmed ? 'pending' : 'collection'}
      title="Record egg collection"
      onBack={back}
      backLabel={'Back to ' + returnTo}
      disabled={pending || local === 'Saving'}
      errors={showingForm ? fieldErrors : undefined}
      footer={
        showingForm && (
          <>
            {saveError && <Message tone="error">{saveError}</Message>}
            <Text accessibilityLiveRegion="polite" style={styles.total}>
              {total === null
                ? 'Check quantities'
                : `Total eggs: ${total.toLocaleString('en-IN')}`}
            </Text>
            <AppButton
              label={pending ? 'Saving collection…' : 'Save collection'}
              pending={pending}
              disabled={refreshing}
              onPress={() => void submit()}
            />
          </>
        )
      }
    >
      {needsVerification ? (
        <>
          <Message tone="error">
            Verify your account to continue with this collection.
          </Message>
          <AppButton
            label="Retry account verification"
            onPress={onVerify}
            pending={refreshing}
          />
        </>
      ) : local === 'Loading' ? (
        <Text style={styles.body}>Checking saved collections…</Text>
      ) : local === 'Unreadable' ? (
        <>
          <Message tone="error">
            Could not open the protected draft. Check storage before recording
            another collection.
          </Message>
          <AppButton
            label="Retry opening draft"
            onPress={() => {
              setLocal('Loading');
              setRestoreAttempt((n) => n + 1);
            }}
          />
        </>
      ) : receipt ? (
        <>
          <Message tone="success">{`Saved · ${receipt.total.toLocaleString('en-IN')} eggs recorded.`}</Message>
          <Text selectable style={styles.body}>
            {receipt.shed} · {receipt.shift}
          </Text>
          <Text style={styles.body}>
            {receipt.date} · {receipt.grade}
          </Text>
          <Text selectable style={styles.body}>
            Reference {receipt.id}
          </Text>
          {cleanupFailed && (
            <>
              <Message tone="error">
                Saved on the farm server. Clear the local retry before starting
                another entry.
              </Message>
              <AppButton
                label="Clear local retry"
                onPress={() =>
                  void eggRecovery.clear(owner, receipt.submissionId).then(
                    () => setCleanupFailed(false),
                    () => setCleanupFailed(true),
                  )
                }
              />
            </>
          )}
          <AppButton
            label="Record another grade"
            disabled={refreshing || cleanupFailed}
            onPress={() => {
              setReceipt(null);
              edit(
                nextGradeDraft({
                  ...draft,
                  collectionDate: receipt.date,
                  shift: receipt.shift,
                  shedId: receipt.shedId,
                  flockId: receipt.flock,
                }),
              );
            }}
          />
          <AppButton
            label="Record another collection"
            disabled={refreshing || cleanupFailed}
            onPress={() => {
              const next = newCollectionDraft();
              setDraft({
                ...next,
                shift:
                  next.collectionDate === receipt.date ? receipt.shift : '',
              });
              setFieldErrors({});
              setSaveError(null);

              setReceipt(null);
            }}
          />
          {onViewRecords && (
            <AppButton
              label="View egg collections"
              onPress={onViewRecords}
              disabled={refreshing}
              variant="secondary"
            />
          )}
        </>
      ) : unconfirmed ? (
        <>
          <Message tone="error">
            {saveError ?? 'Unconfirmed. Check these details before retrying.'}
          </Message>
          <Text style={styles.body}>
            {unconfirmed.collectionDate} · {unconfirmed.shift} ·{' '}
            {eggQualities
              .reduce(
                (sum, { key }) => sum + countCollectedEggs(unconfirmed[key]),
                0,
              )
              .toLocaleString('en-IN')}{' '}
            eggs
          </Text>
          <Text style={styles.body}>
            {setup?.sheds.find((s) => s.id === unconfirmed.shedId)?.name ??
              unconfirmed.shedId}{' '}
            ·{' '}
            {setup?.grades.find((g) => g.id === unconfirmed.gradeId)?.name ??
              unconfirmed.gradeId}
          </Text>
          <Text style={styles.body}>
            {eggQualities
              .map(
                ({ key, label }) =>
                  label + ' ' + countCollectedEggs(unconfirmed[key]),
              )
              .join(' · ')}
          </Text>
          <Text style={styles.body}>
            {unconfirmed.flockId
              ? 'Flock ref ' + unconfirmed.flockId.slice(0, 8)
              : 'Shed only'}
          </Text>
          <Text selectable style={styles.body}>
            Submission {unconfirmed.submissionId}
          </Text>
          <AppButton
            label="Retry submission"
            pending={pending}
            disabled={refreshing}
            onPress={() => void submit()}
          />
        </>
      ) : setupError ? (
        <>
          <Message tone="error">{setupError}</Message>
          <AppButton
            label="Retry loading setup"
            onPress={retrySetup}
            variant="secondary"
          />
        </>
      ) : !setup ? (
        <>
          <ActivityIndicator color={colors.greenDark} />
          <Text accessibilityLiveRegion="polite" style={styles.body}>
            Loading sheds and grades…
          </Text>
        </>
      ) : !setup.sheds.length || !setup.grades.length ? (
        <>
          <Message>
            {`Ask an administrator to add ${!setup.sheds.length && !setup.grades.length ? 'a shed and an egg grade' : !setup.sheds.length ? 'a shed' : 'an egg grade'} in Fieldbook settings.`}
          </Message>
          <AppButton
            label="Reload setup"
            onPress={retrySetup}
            variant="secondary"
          />
        </>
      ) : (
        <>
          <Text accessibilityRole="header" style={styles.label}>
            Collection details
          </Text>
          {local !== 'Ready' && (
            <>
              <Message
                tone={
                  local === 'Unsaved' || local === 'Failed' ? 'error' : 'info'
                }
              >
                {local === 'Saving'
                  ? 'Saving draft…'
                  : local === 'Unsaved'
                    ? 'Draft could not be saved on this device.'
                    : local === 'Failed'
                      ? 'Failed · review this draft before submitting again.'
                      : 'Draft · saved on this device'}
              </Message>
              <AppButton
                label="Discard draft"
                variant="secondary"
                disabled={locked || local === 'Saving'}
                onPress={discard}
              />
            </>
          )}
          <ChoiceField
            {...choiceProps('shedId')}
            placeholder="Choose a shed"
            onChange={(id) => edit(chooseCollectionShed(draft, id))}
          />
          <DateField
            label="Collection date"
            disabled={locked}
            value={draft.collectionDate}
            onChange={(value) => edit({ ...draft, collectionDate: value })}
            error={fieldErrors.collectionDate}
          />
          <FormField
            label="Shift"
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            maxLength={80}
            editable={!locked}
            value={draft.shift}
            onChangeText={(value) => edit({ ...draft, shift: value })}
            error={fieldErrors.shift}
          />
          <ChoiceField
            {...choiceProps('gradeId')}
            placeholder="Choose an egg grade"
            onChange={(gradeId) => edit({ ...draft, gradeId })}
          />
          {!canReadFlocks && (!draft.flockId || draft.flockId === 'shed') && (
            <Text style={styles.body}>
              Shed only · excluded from flock lay rate
            </Text>
          )}
          {!canReadFlocks && draft.flockId && draft.flockId !== 'shed' && (
            <AppButton
              label="Remove flock and record against shed"
              disabled={locked}
              onPress={() => edit({ ...draft, flockId: 'shed' })}
            />
          )}
          {canReadFlocks && shedId && (
            <>
              {flockError && (
                <>
                  <Message>
                    Could not load flocks. You can still record against the
                    shed.
                  </Message>
                  <AppButton
                    label="Retry loading flocks"
                    disabled={locked}
                    onPress={() => {
                      setFlockError(false);
                      setFlockRetry((previous) => previous + 1);
                    }}
                    variant="secondary"
                  />
                </>
              )}
              {!flocks && !flockError && (
                <Text style={styles.body}>Loading optional flocks…</Text>
              )}
              {choices.flockId.length > 2 && (
                <Message>
                  More than one Layers flock has live birds in this shed. Choose
                  the flock for these eggs or select Shed only.
                </Message>
              )}
              {noLayers && (
                <Message tone="warning" announce>
                  No Layers flocks have live birds in this shed. You can still
                  save this collection as Shed only.
                </Message>
              )}
              {flocks && unavailableFlock && !fieldErrors.flockId && (
                <Message tone="error">
                  The previous flock is unavailable. Choose another flock or
                  select Shed only.
                </Message>
              )}
              {(choices.flockId.length > 1 || draft.flockId || flockError) && (
                <ChoiceField
                  {...choiceProps('flockId')}
                  placeholder="Choose a flock"
                  onChange={(flockId) => edit({ ...draft, flockId })}
                />
              )}
            </>
          )}
          <Text accessibilityRole="header" style={styles.label}>
            Egg quantities
          </Text>
          <Text style={styles.body}>
            One tray holds {eggsPerTray} eggs. Blank counts are zero.
          </Text>
          {eggQualities.map(({ key, label }) => (
            <View key={key} style={styles.card}>
              <Text accessibilityRole="header" style={styles.label}>
                {label}
              </Text>
              <View style={styles.quantityRow}>
                {quantityFields.map(({ key: field, label: fieldLabel }) => (
                  <View key={field} style={styles.quantityField}>
                    <FormField
                      testID={`egg-${key}-${field}`}
                      label={fieldLabel}
                      accessibilityLabel={`${fieldLabel} for ${label.toLowerCase()}`}
                      keyboardType="number-pad"
                      maxLength={10}
                      editable={!locked}
                      value={draft.quantities[key][field]}
                      onChangeText={(value) => editQuantity(key, field, value)}
                    />
                  </View>
                ))}
              </View>
              {fieldErrors[key] && (
                <Message tone="error">{fieldErrors[key]}</Message>
              )}
            </View>
          ))}
        </>
      )}
    </TaskScreen>
  );
}

const styles = StyleSheet.create({
  total: {
    color: colors.greenDark,
    fontSize: 17,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  label: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  body: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  quantityRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  quantityField: { flexGrow: 1, flexBasis: 104 },
  card: {
    ...panel,
    gap: 12,
  },
});
