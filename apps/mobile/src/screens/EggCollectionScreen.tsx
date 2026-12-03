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
import {
  countCollectedEggs,
  eggsPerTray,
  type FarmSetupRecord,
  type FlockList,
  type RecordEggCollectionRequest,
} from '@poultry/validation';
import { AppButton } from '../components/AppButton';
import { FormField } from '../components/FormField';
import { Message } from '../components/Message';
import { colors, panel, screenTitle, tones } from '../theme';
import {
  draftEggTotal,
  eggQualities,
  newCollectionDraft,
  parseEggCollectionDraft,
  type EggQuality,
  type QuantityField,
} from './egg-collection-draft';

type Choice = { id: string; name: string };
type Picker = 'shedId' | 'gradeId' | 'flockId';

const pickerLabels: Record<Picker, string> = {
  shedId: 'Shed',
  gradeId: 'Egg grade',
  flockId: 'Flock (optional)',
};
const detailErrors: Record<string, string> = {
  collectionDate: 'Enter a valid date in YYYY-MM-DD format.',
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
  apiClient: ApiClient;
  canReadFlocks: boolean;
  onClose: () => void;
  onViewRecords?: () => void;
  onVerify: () => void;
  refreshError: string | null;
  refreshing: boolean;
}

async function loadFlocks(apiClient: ApiClient, signal: AbortSignal) {
  const flocks: FlockList['flocks'] = [];
  for (let page = 1; !signal.aborted; page++) {
    const result = await apiClient.listFlocks({ page, perPage: 100, signal });
    flocks.push(...result.flocks);
    if (result.page * result.perPage >= result.total || !result.flocks.length)
      break;
  }
  return flocks;
}

export function EggCollectionScreen({
  apiClient,
  canReadFlocks,
  onClose,
  onViewRecords,
  onVerify,
  refreshError,
  refreshing,
}: Props) {
  const [draft, setDraft] = useState(newCollectionDraft);
  const [edited, setEdited] = useState(false);
  const [picker, setPicker] = useState<Picker | null>(null);
  const [setup, setSetup] = useState<{
    sheds: FarmSetupRecord[];
    grades: FarmSetupRecord[];
  } | null>(null);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [setupRetry, setSetupRetry] = useState(0);
  const [flocks, setFlocks] = useState<FlockList['flocks'] | null>(null);
  const [flockError, setFlockError] = useState(false);
  const [flockRetry, setFlockRetry] = useState(0);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [unconfirmed, setUnconfirmed] =
    useState<RecordEggCollectionRequest | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{ id: string; total: number } | null>(
    null,
  );
  const posting = useRef(false);
  const needsVerification = !!refreshError;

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
        if (error instanceof ApiClientError && error.status === 401) onVerify();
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
    void loadFlocks(apiClient, controller.signal).then(
      (records) => {
        if (controller.signal.aborted) return;
        setFlockError(false);
        setFlocks(records);
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiClientError && error.status === 401) onVerify();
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
    if (picker) {
      setPicker(null);
      return;
    }
    if (!edited || receipt) {
      onClose();
      return;
    }
    Alert.alert(
      unconfirmed ? 'Leave an unconfirmed submission?' : 'Discard this draft?',
      unconfirmed
        ? 'The collection may already be recorded. Check with your administrator before entering it again.'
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
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        back();
        return true;
      },
    );
    return () => subscription.remove();
  });

  function retrySetup() {
    setSetup(null);
    setSetupError(null);
    setSetupRetry((previous) => previous + 1);
  }

  function edit(next: typeof draft) {
    setDraft(next);
    setEdited(true);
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

  async function submit() {
    if (posting.current || refreshing || needsVerification) return;
    let request = unconfirmed;
    if (!request) {
      const input = parseEggCollectionDraft(
        canReadFlocks ? draft : { ...draft, flockId: '' },
        randomUUID(),
      );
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
      request = input.data;
    }

    posting.current = true;
    setPending(true);
    setSaveError(null);
    try {
      const result = await apiClient.recordEggCollection(request);
      setUnconfirmed(null);
      setReceipt({
        id: result.id,
        total: eggQualities.reduce(
          (sum, { key }) => sum + countCollectedEggs(request[key]),
          0,
        ),
      });
    } catch (error) {
      const uncertain =
        !(error instanceof ApiClientError) ||
        error.status === null ||
        error.status >= 500 ||
        error.code === 'INVALID_RESPONSE';
      if (uncertain) {
        setUnconfirmed(request);
        setSaveError(
          'Could not confirm the save. Retry this submission when connected.',
        );
      } else {
        // A later rejection cannot confirm the result of an earlier interrupted request.
        if (error.status === 401 || error.status === 403) {
          setSaveError(
            'Your account could not submit this collection. Check your access and try again.',
          );
          onVerify();
        } else {
          setSaveError(
            'The server rejected the collection. Check the details or contact your administrator.',
          );
        }
      }
    } finally {
      posting.current = false;
      setPending(false);
    }
  }

  const choices: Record<Picker, Choice[]> = {
    shedId: setup?.sheds ?? [],
    gradeId: setup?.grades ?? [],
    flockId: [
      { id: '', name: 'Record against shed' },
      ...(flocks ?? [])
        .filter(({ placements }) =>
          placements.some((placement) => placement.shedId === shedId),
        )
        .map(({ id, batchCode }) => ({ id, name: batchCode })),
    ],
  };
  const activePicker = picker === 'flockId' && !canReadFlocks ? null : picker;
  const locked = pending || refreshing;
  const total = draftEggTotal(draft);

  function pickerField(field: Picker) {
    const name = choices[field].find(({ id }) => id === draft[field])?.name;
    return (
      <View style={styles.field}>
        <Text style={styles.label}>{pickerLabels[field]}</Text>
        <AppButton
          label={
            name ??
            (
              {
                shedId: 'Choose a shed',
                gradeId: 'Choose an egg grade',
                flockId: 'Choose a flock',
              } satisfies Record<Picker, string>
            )[field]
          }
          accessibilityLabel={`${pickerLabels[field]}, ${name ?? 'choose'}`}
          onPress={() => setPicker(field)}
          disabled={locked}
          variant="secondary"
        />
        {fieldErrors[field] && (
          <Message tone="error">{fieldErrors[field]}</Message>
        )}
      </View>
    );
  }

  return (
    <ScrollView
      key={activePicker ?? 'collection'}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <AppButton
        label={picker ? 'Back to collection' : 'Back to Today'}
        onPress={back}
        disabled={pending}
        variant="secondary"
      />
      <Text accessibilityRole="header" style={styles.title}>
        {activePicker && !needsVerification
          ? pickerLabels[activePicker]
          : 'Record egg collection'}
      </Text>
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
      ) : activePicker ? (
        choices[activePicker].map(({ id, name }) => (
          <AppButton
            key={id}
            label={name}
            onPress={() => {
              edit(
                activePicker === 'shedId' && id !== shedId
                  ? { ...draft, shedId: id, flockId: '' }
                  : { ...draft, [activePicker]: id },
              );
              setPicker(null);
            }}
            disabled={locked}
            variant={draft[activePicker] === id ? 'primary' : 'secondary'}
          />
        ))
      ) : receipt ? (
        <>
          <Message tone="success">{`Collection recorded. ${receipt.total.toLocaleString('en-IN')} eggs.`}</Message>
          <Text selectable style={styles.body}>
            Reference {receipt.id}
          </Text>
          <AppButton
            label="Record another collection"
            disabled={refreshing}
            onPress={() => {
              setDraft(newCollectionDraft());
              setEdited(false);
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
            {saveError ?? 'The save is awaiting confirmation.'}
          </Message>
          <Text style={styles.body}>
            {unconfirmed.collectionDate} · {unconfirmed.shift} ·{' '}
            {total?.toLocaleString('en-IN')} eggs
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
          <FormField
            label="Collection date (YYYY-MM-DD)"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={10}
            editable={!locked}
            value={draft.collectionDate}
            onChangeText={(value) => edit({ ...draft, collectionDate: value })}
            error={fieldErrors.collectionDate}
          />
          <FormField
            label="Shift"
            autoCapitalize="sentences"
            maxLength={80}
            editable={!locked}
            value={draft.shift}
            onChangeText={(value) => edit({ ...draft, shift: value })}
            error={fieldErrors.shift}
          />
          {pickerField('shedId')}
          {pickerField('gradeId')}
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
              {(choices.flockId.length > 1 || draft.flockId) &&
                pickerField('flockId')}
            </>
          )}
          <Text style={styles.body}>
            One tray holds {eggsPerTray} eggs. Blank counts are zero.
          </Text>
          {eggQualities.map(({ key, label }) => (
            <View
              key={key}
              style={[
                styles.card,
                { backgroundColor: tones[qualityTone[key]].wash },
              ]}
            >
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
          <MetricTile
            label="Total eggs"
            value={
              total === null
                ? 'Check quantities'
                : total.toLocaleString('en-IN')
            }
            live
          />
          {saveError && <Message tone="error">{saveError}</Message>}
          <AppButton
            label="Record collection"
            pending={pending}
            disabled={refreshing}
            onPress={() => void submit()}
          />
        </>
      )}
    </ScrollView>
  );
}

const qualityTone = { good: 'green', cracked: 'clay', dirty: 'gold' } as const;

const styles = StyleSheet.create({
  content: { gap: 16, padding: 20, paddingBottom: 32 },
  title: screenTitle,
  label: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  body: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  field: { gap: 7 },
  quantityRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  quantityField: { flexGrow: 1, flexBasis: 104 },
  card: {
    ...panel,
    gap: 12,
  },
});
