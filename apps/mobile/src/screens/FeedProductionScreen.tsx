import type { DraftExit } from './FarmDraftGate';
import { CheckpointError } from '../farm/operation-recovery';
import { TaskScreen } from '../components/TaskScreen';
import {
  batchCheckSchema,
  type BatchCheck,
  FeedProductionRequest,
  FeedProductionVersion,
} from '@poultry/validation';
import { isDefiniteRejection, withSubmissionTimeout } from '../farm/submission';
import { randomUUID } from 'expo-crypto';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ApiClientError, type ApiClient } from '@poultry/api-client';
import { AppButton } from '../components/AppButton';
import { DateField } from '../components/DateField';
import { FormField } from '../components/FormField';
import { Message } from '../components/Message';
import { MetricTile } from '../components/MetricTile';
import { farmDate } from '../farm/date';
import {
  prepareFeedProduction,
  type FeedProductionDraft,
} from '../farm/feed-production';
import { colors } from '../theme';

interface Props {
  initialDraft?: FeedProductionDraft;
  onDraftExit: DraftExit;
  canReadIngredients: boolean;
  canEstimate: boolean;
  apiClient: ApiClient;
  onClose: () => void;
  onVerify: () => void;
  refreshError: string | null;
  refreshing: boolean;
}

const fieldMessages = {
  formulaVersionId: 'Choose a saved formula version.',
  producedOn: 'Choose a valid date.',
  producedKg: 'Enter a positive weight in kg, using a decimal point if needed.',
};

type FieldErrors = Partial<Record<keyof FeedProductionDraft, string>>;

const newDraft = (): FeedProductionDraft => ({
  formulaVersionId: '',
  producedOn: farmDate(),
  producedKg: '',
});

const versionLabel = ({ name, version }: FeedProductionVersion) =>
  `${name} · Version ${version}`;

async function loadVersions(apiClient: ApiClient, signal: AbortSignal) {
  const perPage = 100;
  const versions = new Map<string, FeedProductionVersion>();
  for (let page = 1; !signal.aborted; page++) {
    const rows = await apiClient.listFeedProductionVersions({
      page,
      perPage,
      signal,
    });
    for (const row of rows) versions.set(row.id, row);
    if (rows.length < perPage) break;
  }
  return [...versions.values()];
}

export function FeedProductionScreen({
  canReadIngredients,
  canEstimate,
  apiClient,
  initialDraft,
  onDraftExit,
  onClose,
  onVerify,
  refreshError,
  refreshing,
}: Props) {
  const [draft, setDraft] = useState(() => initialDraft ?? newDraft());
  const [checking, setChecking] = useState(false);
  const [preview, setPreview] = useState<BatchCheck | null>(null);
  const check = useRef<AbortController | null>(null);
  useEffect(() => () => check.current?.abort(), []);
  const [edited, setEdited] = useState(!!initialDraft);
  const [versions, setVersions] = useState<FeedProductionVersion[] | null>(
    null,
  );
  const [setupError, setSetupError] = useState(false);
  const [search, setSearch] = useState('');
  const [setupRetry, setSetupRetry] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState<FeedProductionRequest | null>(
    null,
  );
  const [receipt, setReceipt] = useState<{ id: string; kg: string } | null>(
    null,
  );
  const previous = useRef<FeedProductionRequest | null>(null);
  const posting = useRef(false);
  const needsVerification = !!refreshError;
  const locked = pending || refreshing;
  const selected = versions?.find(({ id }) => id === draft.formulaVersionId);
  const ready =
    preview &&
    preview.formulaVersionId === draft.formulaVersionId &&
    preview.producedKg === draft.producedKg.trim() &&
    (!canReadIngredients ||
      preview.rows.every((r) => r.availableKg !== undefined && !r.short));
  async function previewBatch() {
    const parsed = batchCheckSchema.safeParse({
      formulaVersionId: draft.formulaVersionId,
      producedKg: draft.producedKg.trim(),
    });
    if (!parsed.success) {
      setFieldErrors(
        !selected
          ? { formulaVersionId: fieldMessages.formulaVersionId }
          : { producedKg: fieldMessages.producedKg },
      );
      return;
    }
    check.current?.abort();
    const controller = new AbortController();
    check.current = controller;
    setChecking(true);
    setPreview(null);
    setSaveError(null);
    try {
      const data = await apiClient.checkBatch(parsed.data, {
        signal: controller.signal,
      });
      if (!controller.signal.aborted) setPreview(data);
    } catch {
      if (!controller.signal.aborted)
        setSaveError('Could not check this version. Retry when connected.');
    } finally {
      if (!controller.signal.aborted) setChecking(false);
    }
  }

  useEffect(() => {
    if (needsVerification) return;
    const controller = new AbortController();
    void loadVersions(apiClient, controller.signal).then(
      (rows) => {
        if (controller.signal.aborted) return;
        setSetupError(false);
        setVersions(rows);
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setSetupError(true);
        if (
          error instanceof ApiClientError &&
          (error.status === 401 || error.status === 403)
        ) {
          onVerify();
        }
      },
    );
    return () => controller.abort();
  }, [apiClient, needsVerification, onVerify, setupRetry]);

  function back() {
    if (posting.current) return;
    if (pickerOpen) {
      setPickerOpen(false);
      return;
    }
    if (!edited || receipt) {
      onClose();
      return;
    }
    if (unconfirmed) onClose();
    else onDraftExit(draft);
  }

  function reloadVersions() {
    setVersions(null);
    setSetupError(false);
    setSetupRetry((current) => current + 1);
  }

  function edit(field: keyof FeedProductionDraft, value: string) {
    check.current?.abort();
    setChecking(false);
    setPreview(null);
    setDraft((current) => ({ ...current, [field]: value }));
    setEdited(true);
    setFieldErrors({});
    setSaveError(null);
  }

  async function submit() {
    if (posting.current || refreshing || needsVerification) return;
    let request = unconfirmed;
    if (!request) {
      if (canReadIngredients && !ready) return;
      const parsed = prepareFeedProduction(draft, previous.current, randomUUID);
      if (!parsed.success || !selected) {
        const errors: FieldErrors = {};
        for (const issue of parsed.error?.issues ?? []) {
          const field = issue.path[0] as keyof FeedProductionDraft;
          errors[field] = fieldMessages[field];
        }
        if (!selected) errors.formulaVersionId = fieldMessages.formulaVersionId;
        setFieldErrors(errors);
        return;
      }
      request = parsed.data;
    }

    previous.current = request;
    posting.current = true;
    setPending(true);
    setSaveError(null);
    try {
      const { id } = await withSubmissionTimeout((signal) =>
        apiClient.recordFeedProduction(request, { signal }),
      );
      setUnconfirmed(null);
      setReceipt({ id, kg: request.producedKg });
    } catch (error) {
      if (error instanceof CheckpointError) {
        setSaveError(error.message);
      } else if (!isDefiniteRejection(error)) {
        setUnconfirmed(request);
        setSaveError(
          'Could not confirm the save. Retry this submission when connected.',
        );
      } else if (error.status === 401 || error.status === 403) {
        setSaveError(
          'Your account could not submit this batch. Check your access and try again.',
        );
        onVerify();
      } else if (error.code === 'CONFLICT') {
        setPreview(null);
        setSaveError(error.message);
      } else if (error.code === 'NOT_FOUND' && !unconfirmed) {
        edit('formulaVersionId', '');
        setFieldErrors({
          formulaVersionId:
            'This version is unavailable. Choose another version.',
        });
        reloadVersions();
      } else {
        setSaveError(
          'The server rejected this submission. Check the batch details or contact your administrator.',
        );
      }
    } finally {
      posting.current = false;
      setPending(false);
    }
  }

  if (pickerOpen && versions && !setupError && !needsVerification) {
    return (
      <TaskScreen
        title="Formula version"
        backLabel="Back to production"
        onBack={back}
      >
        {(header) => (
          <FlatList
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={
              <>
                {header}
                <FormField
                  label="Search"
                  value={search}
                  onChangeText={setSearch}
                  autoCorrect={false}
                />
              </>
            }
            ListEmptyComponent={<Text>No matches found.</Text>}
            contentContainerStyle={styles.content}
            data={versions.filter((v) =>
              versionLabel(v)
                .toLowerCase()
                .includes(search.trim().toLowerCase()),
            )}
            keyExtractor={({ id }) => id}
            renderItem={({ item }) => (
              <AppButton
                label={versionLabel(item)}
                selected={item.id === draft.formulaVersionId}
                onPress={() => {
                  edit('formulaVersionId', item.id);
                  setPickerOpen(false);
                }}
                disabled={locked}
                variant={
                  item.id === draft.formulaVersionId ? 'primary' : 'secondary'
                }
              />
            )}
          />
        )}
      </TaskScreen>
    );
  }

  return (
    <TaskScreen
      key={receipt ? 'receipt' : unconfirmed ? 'retry' : 'form'}
      title="Record feed production"
      onBack={back}
      backLabel="Back to Work"
      disabled={pending}
      errors={!needsVerification ? fieldErrors : undefined}
    >
      {receipt ? (
        <>
          <Message tone="success">Feed batch recorded.</Message>
          {selected && (
            <Text style={styles.body}>
              {versionLabel(selected)} · {draft.producedOn}
            </Text>
          )}
          <MetricTile label="Feed produced" value={`${receipt.kg} kg`} />
          <Text selectable style={styles.body}>
            Batch reference {receipt.id}
          </Text>
          <AppButton
            label="Record another batch"
            disabled={refreshing || needsVerification}
            onPress={() => {
              previous.current = null;
              setPreview(null);
              setDraft(newDraft());
              setEdited(false);
              setFieldErrors({});
              setReceipt(null);
              reloadVersions();
            }}
          />
        </>
      ) : needsVerification ? (
        <>
          <Message tone="error">
            Verify your account to continue with this batch.
          </Message>
          <AppButton
            label="Retry account verification"
            onPress={onVerify}
            pending={refreshing}
          />
        </>
      ) : unconfirmed ? (
        <>
          <Message tone="error">
            {saveError ?? 'The save is awaiting confirmation.'}
          </Message>
          {selected && (
            <Text style={styles.body}>{versionLabel(selected)}</Text>
          )}
          <Text style={styles.body}>
            {unconfirmed.producedOn} · {unconfirmed.producedKg} kg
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
          <Message tone="error">
            Could not load formula versions. Try again.
          </Message>
          <AppButton
            label="Retry loading formulas"
            disabled={refreshing}
            onPress={reloadVersions}
            variant="secondary"
          />
        </>
      ) : !versions ? (
        <>
          <ActivityIndicator color={colors.greenDark} />
          <Text accessibilityLiveRegion="polite" style={styles.body}>
            Loading formula versions…
          </Text>
        </>
      ) : !versions.length ? (
        <>
          <Message>
            Ask an administrator to save a feed formula in the web dashboard.
          </Message>
          <AppButton
            label="Reload formulas"
            disabled={refreshing}
            onPress={reloadVersions}
            variant="secondary"
          />
        </>
      ) : (
        <>
          <View style={styles.field}>
            <Text style={styles.label}>Formula version</Text>
            <AppButton
              label={
                selected ? versionLabel(selected) : 'Choose a formula version'
              }
              accessibilityLabel={
                selected
                  ? `Formula version, ${versionLabel(selected)}`
                  : 'Choose a formula version'
              }
              onPress={() => {
                setSearch('');
                setPickerOpen(true);
              }}
              disabled={locked}
              variant="secondary"
            />
            {fieldErrors.formulaVersionId && (
              <Message tone="error">{fieldErrors.formulaVersionId}</Message>
            )}
          </View>
          <DateField
            label="Production date"
            disabled={locked}
            value={draft.producedOn}
            onChange={(value) => edit('producedOn', value)}
            error={fieldErrors.producedOn}
          />
          <FormField
            label="Output weight (kg)"
            keyboardType="decimal-pad"
            maxLength={40}
            editable={!locked}
            value={draft.producedKg}
            onChangeText={(value) => edit('producedKg', value)}
            error={fieldErrors.producedKg}
          />
          <AppButton
            label={
              canReadIngredients ? 'Check ingredient stock' : 'Preview recipe'
            }
            disabled={locked}
            pending={checking}
            variant="secondary"
            onPress={() => void previewBatch()}
          />
          {canReadIngredients && !preview && !checking && (
            <Message>
              Check ingredient stock for this version and weight before
              recording.
            </Message>
          )}
          {preview && (
            <View style={styles.field}>
              <Text style={styles.label}>
                Recipe · {preview.basisKg} kg basis · {preview.producedKg} kg
                batch
              </Text>
              {canReadIngredients && preview.capacityKg !== null && (
                <Text style={styles.label}>
                  Maximum from stock · {preview.capacityKg} kg
                </Text>
              )}
              {preview.rows.map((row) => (
                <View key={row.ingredientId} style={styles.ingredient}>
                  <Text style={styles.label}>
                    {row.ingredientName} · {row.requiredKg} kg needed
                  </Text>
                  {canReadIngredients && row.availableKg !== undefined && (
                    <Text style={styles.body}>
                      {row.availableKg} kg available
                    </Text>
                  )}
                  {canReadIngredients && row.short && (
                    <Message tone="error">
                      {'Short by ' + row.shortageKg + ' kg'}
                    </Message>
                  )}
                </View>
              ))}
              {canReadIngredients && canEstimate && preview.estimate && (
                <Text style={styles.label}>
                  Estimated ₹{preview.estimate.total_cost} · ₹
                  {preview.estimate.cost_per_kg}/kg
                </Text>
              )}
              <Text style={styles.body}>
                Stock is checked again when saved. This preview reserves
                nothing.
              </Text>
            </View>
          )}
          {saveError && <Message tone="error">{saveError}</Message>}
          <AppButton
            label="Record batch"
            pending={pending}
            disabled={refreshing || checking || (canReadIngredients && !ready)}
            onPress={() => void submit()}
          />
        </>
      )}
    </TaskScreen>
  );
}

const styles = StyleSheet.create({
  ingredient: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  content: { gap: 16, padding: 20, paddingBottom: 32 },
  label: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  body: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  field: { gap: 7 },
});
