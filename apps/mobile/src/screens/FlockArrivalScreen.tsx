import { MetricTile } from '../components/MetricTile';
import { randomUUID } from 'expo-crypto';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ApiClientError, type ApiClient } from '@poultry/api-client';
import type { CreateFlockRequest, FarmSetupRecord } from '@poultry/validation';
import { AppButton } from '../components/AppButton';
import { FormField } from '../components/FormField';
import { Message } from '../components/Message';
import {
  flockAllocation,
  newFlockArrivalDraft,
  parseFlockArrival,
  type FlockArrivalDraft,
  type PlacementDraft,
} from '../farm/flock-arrival';
import { colors, panel, screenTitle } from '../theme';

type Picker = { kind: 'breed' } | { kind: 'shed'; rowId: string };
type Setup =
  | { status: 'ready'; breeds: FarmSetupRecord[]; sheds: FarmSetupRecord[] }
  | { status: 'error'; verify: boolean };

const labels: Record<string, string> = {
  batchCode: 'Enter the batch code.',
  breedId: 'Choose a breed.',
  arrivalDate: 'Enter a valid date in YYYY-MM-DD format.',
  ageAtArrival: 'Enter the age as a whole number, including zero.',
  birdsHoused: 'Enter a positive whole number of birds.',
};
const counts = new Intl.NumberFormat('en-IN');

interface Props {
  apiClient: ApiClient;
  refreshing: boolean;
  refreshError: string | null;
  onClose: () => void;
  onVerify: () => Promise<void>;
  onViewFlocks?: () => void;
}

export function FlockArrivalScreen({
  apiClient,
  refreshing,
  refreshError,
  onClose,
  onVerify,
  onViewFlocks,
}: Props) {
  const [draft, setDraft] = useState(() => newFlockArrivalDraft(randomUUID()));
  const [edited, setEdited] = useState(false);
  const [picker, setPicker] = useState<Picker | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState<CreateFlockRequest | null>(
    null,
  );
  const [receipt, setReceipt] = useState<{
    id: string;
    batchCode: string;
    birdsHoused: number;
  } | null>(null);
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

  function back() {
    if (posting.current) return;
    if (picker) {
      setPicker(null);
      return;
    }
    if (!edited || receipt) {
      onClose();
      return;
    }
    Alert.alert(
      unconfirmed ? 'Leave an unconfirmed arrival?' : 'Discard this draft?',
      unconfirmed
        ? 'The flock may already be registered. Check with your administrator before entering it again.'
        : 'The details you entered will be lost.',
      [
        { text: 'Keep working', style: 'cancel' },
        {
          text: unconfirmed ? 'Leave' : 'Discard draft',
          style: 'destructive',
          onPress: onClose,
        },
      ],
    );
  }

  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => listener.remove();
  });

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

  async function save() {
    if (posting.current || blocked || refreshing) return;

    let request = unconfirmed;
    if (!request) {
      if (setup?.status !== 'ready') return;
      const result = parseFlockArrival(draft, randomUUID());
      if (!result.success) {
        const errors: Record<string, string> = {};
        for (const { path, message } of result.error.issues) {
          const field = String(path[0]);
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
      const saved = await apiClient.createFlock(request);
      setUnconfirmed(null);
      setReceipt({
        id: saved.id,
        batchCode: request.batchCode,
        birdsHoused: request.birdsHoused,
      });
    } catch (error) {
      const batchIssue =
        error instanceof ApiClientError
          ? error.issues.find(({ path }) => path[0] === 'batchCode')
          : undefined;
      if (batchIssue) {
        setUnconfirmed(null);
        setIssues({ batchCode: batchIssue.message });
      } else if (
        !(error instanceof ApiClientError) ||
        error.status === null ||
        error.status === 408 ||
        error.status >= 500 ||
        error.code === 'INVALID_RESPONSE'
      ) {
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
  const selectedBreed = breeds.find(({ id }) => id === draft.breedId)?.name;
  const pickerRow = picker?.kind === 'shed' ? picker.rowId : null;
  const selected =
    picker?.kind === 'breed'
      ? draft.breedId
      : draft.placements.find(({ rowId }) => rowId === pickerRow)?.shedId;
  const choices =
    picker?.kind === 'breed'
      ? breeds
      : sheds.filter(
          ({ id }) =>
            !draft.placements.some(
              (row) => row.rowId !== pickerRow && row.shedId === id,
            ),
        );
  const allocation = flockAllocation(draft);
  const locked = pending || refreshing;
  const pickTitle = picker?.kind === 'breed' ? 'Choose breed' : 'Choose shed';

  return (
    <ScrollView
      key={picker?.kind ?? (receipt ? 'receipt' : 'form')}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <AppButton
        label={picker ? 'Back to arrival' : 'Back to Today'}
        onPress={back}
        disabled={pending}
        variant="secondary"
      />
      <Text accessibilityRole="header" style={styles.title}>
        {picker && !blocked ? pickTitle : 'Register flock arrival'}
      </Text>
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
          <Text selectable style={styles.body}>
            Reference {receipt.id}
          </Text>
          <AppButton
            label="Register another flock"
            disabled={refreshing}
            onPress={() => {
              setDraft(newFlockArrivalDraft(randomUUID()));
              setEdited(false);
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
          <Text style={styles.body}>
            {unconfirmed.batchCode} · {counts.format(unconfirmed.birdsHoused)}{' '}
            birds
          </Text>
          <AppButton
            label="Retry submission"
            pending={pending}
            disabled={refreshing}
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
      ) : picker ? (
        choices.map(({ id, name }) => (
          <AppButton
            key={id}
            label={name}
            disabled={locked}
            variant={selected === id ? 'primary' : 'secondary'}
            onPress={() => {
              if (picker.kind === 'breed') edit({ breedId: id });
              else editPlacement(picker.rowId, { shedId: id });
              setPicker(null);
            }}
          />
        ))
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
          <View style={styles.field}>
            <Text style={styles.label}>Breed</Text>
            <AppButton
              label={selectedBreed ?? 'Choose breed'}
              accessibilityLabel={`Breed, ${selectedBreed ?? 'choose'}`}
              disabled={locked}
              onPress={() => setPicker({ kind: 'breed' })}
              variant="secondary"
            />
            {issues.breedId && <Message tone="error">{issues.breedId}</Message>}
          </View>
          <FormField
            label="Arrival date (YYYY-MM-DD)"
            maxLength={10}
            autoCorrect={false}
            value={draft.arrivalDate}
            editable={!locked}
            error={issues.arrivalDate}
            onChangeText={(arrivalDate) => edit({ arrivalDate })}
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
                  accessibilityLabel={`${ageUnit}, ${draft.ageUnit === ageUnit ? 'selected' : 'select'}`}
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
            const shedError = issues[`placements.${index}.shedId`];
            return (
              <View key={row.rowId} style={styles.card}>
                <AppButton
                  label={name ?? 'Choose shed'}
                  accessibilityLabel={`Placement ${index + 1} shed, ${name ?? 'choose'}`}
                  disabled={locked}
                  onPress={() => setPicker({ kind: 'shed', rowId: row.rowId })}
                  variant="secondary"
                />
                {shedError && <Message tone="error">{shedError}</Message>}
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
          {saveError && <Message tone="error">{saveError}</Message>}
          <AppButton
            label="Register flock"
            pending={pending}
            disabled={refreshing}
            onPress={() => void save()}
          />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, padding: 20, paddingBottom: 32 },
  title: screenTitle,
  label: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  body: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  field: { gap: 7 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: {
    ...panel,
    gap: 10,
  },
});
