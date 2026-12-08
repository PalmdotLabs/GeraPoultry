import { randomUUID } from 'expo-crypto';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ApiClientError, type ApiClient } from '@poultry/api-client';
import {
  feedDistributionRequestSchema,
  type FeedDistributionRequest,
  type FeedMovementSetup,
} from '@poultry/validation';
import { AppButton } from '../components/AppButton';
import { DateField } from '../components/DateField';
import { FormField } from '../components/FormField';
import { Message } from '../components/Message';
import { farmDate } from '../farm/date';
import { colors, panel, workTitle } from '../theme';

type Movement = Extract<FeedDistributionRequest, { action: 'movement' }>;
type Picker = 'formulas' | 'sheds';
type Draft = Pick<
  Movement,
  'direction' | 'formulaId' | 'shedId' | 'movedOn' | 'quantityKg'
>;

interface Props {
  apiClient: ApiClient;
  direction: Movement['direction'];
  onClose: () => void;
  onVerify: () => void;
  refreshError: string | null;
  refreshing: boolean;
}

async function loadSetup(apiClient: ApiClient, signal: AbortSignal) {
  const perPage = 100;
  const setup: FeedMovementSetup = { formulas: [], sheds: [], millStock: [] };
  for (let page = 1; !signal.aborted; page++) {
    const rows = await apiClient.listFeedMovementSetup({
      page,
      perPage,
      signal,
    });
    setup.formulas.push(...rows.formulas);
    setup.sheds.push(...rows.sheds);
    setup.millStock.push(...rows.millStock);
    if (
      Math.max(rows.formulas.length, rows.sheds.length, rows.millStock.length) <
      perPage
    )
      break;
  }
  return setup;
}

export function FeedMovementScreen({
  apiClient,
  direction,
  onClose,
  onVerify,
  refreshError,
  refreshing,
}: Props) {
  const [draft, setDraft] = useState<Draft>(() => ({
    direction,
    formulaId: '',
    shedId: '',
    movedOn: farmDate(),
    quantityKg: '',
  }));
  const [edited, setEdited] = useState(false);
  const [setup, setSetup] = useState<FeedMovementSetup | null>(null);
  const [setupError, setSetupError] = useState(false);
  const [setupRetry, setSetupRetry] = useState(0);
  const [picker, setPicker] = useState<Picker | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState<Movement | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);
  const [availabilityAttempt, setAvailabilityAttempt] = useState(0);
  const [availability, setAvailability] = useState<{
    key: string;
    quantityKg: string | null;
  } | null>(null);
  const posting = useRef(false);
  const needsVerification = !!refreshError;
  const isReturn = direction === 'return';
  const title = isReturn
    ? 'Return unused feed to mill'
    : 'Transfer feed to shed';
  const formula = setup?.formulas.find(({ id }) => id === draft.formulaId);
  const shed = setup?.sheds.find(({ id }) => id === draft.shedId);
  const stock = setup?.millStock.find(({ id }) => id === draft.formulaId);
  const from = isReturn ? (shed?.name ?? 'Selected shed') : 'Feed mill';
  const to = isReturn ? 'Feed mill' : (shed?.name ?? 'Selected shed');
  const quantity = draft.quantityKg.trim();
  const showingForm =
    !receipt &&
    !needsVerification &&
    !unconfirmed &&
    !setupError &&
    !!setup?.formulas.length &&
    !!setup.sheds.length;

  const formulaId = formula?.id;
  const shedId = shed?.id;
  const availabilityKey = `${formulaId}:${shedId}:${availabilityAttempt}`;
  const checkingAvailability =
    isReturn && showingForm && !!formulaId && !!shedId;
  const currentAvailability =
    availability?.key === availabilityKey ? availability : null;

  const movementSummary = (
    <View style={styles.summary}>
      <Text style={styles.route}>From {from}</Text>
      <Text style={styles.route}>To {to}</Text>
      <Text style={styles.amount}>
        {quantity ? `${quantity} kg` : 'Enter weight in kg'}
      </Text>
    </View>
  );

  useEffect(() => {
    if (needsVerification) return;
    const controller = new AbortController();
    void loadSetup(apiClient, controller.signal).then(
      (data) => {
        if (controller.signal.aborted) return;
        setSetup(data);
        setSetupError(false);
      },
      (caught: unknown) => {
        if (controller.signal.aborted) return;
        setSetupError(true);
        if (
          caught instanceof ApiClientError &&
          (caught.status === 401 || caught.status === 403)
        )
          onVerify();
      },
    );
    return () => controller.abort();
  }, [apiClient, needsVerification, onVerify, setupRetry]);

  useEffect(() => {
    if (!checkingAvailability || !formulaId || !shedId) return;
    const controller = new AbortController();
    const { signal } = controller;
    void apiClient
      .getFeedReturnAvailability(formulaId, shedId, { signal })
      .then(
        ({ quantityKg }) => {
          if (!signal.aborted)
            setAvailability({ key: availabilityKey, quantityKg });
        },
        () => {
          if (!signal.aborted)
            setAvailability({ key: availabilityKey, quantityKg: null });
        },
      );
    return () => controller.abort();
  }, [apiClient, availabilityKey, checkingAvailability, formulaId, shedId]);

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
        ? 'The movement may already be recorded. Check with your administrator before entering it again.'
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

  function edit(field: Exclude<keyof Draft, 'direction'>, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    if (field === 'formulaId' || field === 'shedId') {
      setAvailabilityAttempt((attempt) => attempt + 1);
    }
    setEdited(true);
    setError(null);
  }

  async function submit() {
    if (posting.current || refreshing || needsVerification) return;
    const parsed = feedDistributionRequestSchema.safeParse(
      unconfirmed ?? {
        ...draft,
        action: 'movement',
        quantityKg: draft.quantityKg.trim(),
        submissionId: randomUUID(),
      },
    );
    if (
      !parsed.success ||
      parsed.data.action !== 'movement' ||
      (!unconfirmed && (!formula || !shed))
    ) {
      setError(
        'Choose a formula, shed and movement date, and enter a positive weight in kg.',
      );
      return;
    }

    const request = parsed.data;
    posting.current = true;
    setPending(true);
    setError(null);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);
    try {
      const { id } = await apiClient.recordFeedDistribution(request, {
        signal: controller.signal,
      });
      setUnconfirmed(null);
      setReceipt(id);
    } catch (caught) {
      if (
        !(caught instanceof ApiClientError) ||
        caught.status === null ||
        caught.status >= 500 ||
        caught.code === 'INVALID_RESPONSE'
      ) {
        setUnconfirmed(request);
        setError(
          'Could not confirm the save. Retry this submission when connected.',
        );
      } else if (caught.status === 401 || caught.status === 403) {
        setError('Verify your account and permissions, then try again.');
        onVerify();
      } else if (
        caught.code === 'CONFLICT' ||
        caught.code === 'VALIDATION_ERROR'
      ) {
        setError(caught.message);
        if (isReturn && caught.code === 'CONFLICT') {
          setAvailabilityAttempt((attempt) => attempt + 1);
        }
      } else {
        setError(
          'The server rejected this movement. Check the details or contact your administrator.',
        );
      }
    } finally {
      clearTimeout(timeout);
      posting.current = false;
      setPending(false);
    }
  }

  if (picker && setup && !setupError && !needsVerification) {
    const field = picker === 'formulas' ? 'formulaId' : 'shedId';
    return (
      <FlatList
        contentContainerStyle={styles.content}
        data={setup[picker]}
        keyExtractor={({ id }) => id}
        ListHeaderComponent={
          <>
            <AppButton
              label="Back to movement"
              onPress={back}
              variant="secondary"
            />
            <Text accessibilityRole="header" style={styles.title}>
              {picker === 'formulas'
                ? 'Choose a feed formula'
                : 'Choose a shed'}
            </Text>
          </>
        }
        renderItem={({ item }) => (
          <AppButton
            label={item.name}
            accessibilityLabel={
              item.id === draft[field] ? `${item.name}, selected` : item.name
            }
            variant={item.id === draft[field] ? 'primary' : 'secondary'}
            disabled={refreshing}
            onPress={() => {
              edit(field, item.id);
              setPicker(null);
            }}
          />
        )}
      />
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <AppButton
          label="Back to Work"
          onPress={back}
          disabled={pending}
          variant="secondary"
        />
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        {receipt ? (
          <>
            <Message tone="success">
              {isReturn ? 'Feed return saved.' : 'Feed transfer saved.'}
            </Message>
            {movementSummary}
            <Text style={styles.body}>
              {formula?.name} · {draft.movedOn}
            </Text>
            <Text selectable style={styles.body}>
              Movement reference {receipt}
            </Text>
          </>
        ) : needsVerification ? (
          <>
            <Message tone="error">{refreshError}</Message>
            <AppButton
              label="Retry account verification"
              onPress={onVerify}
              pending={refreshing}
            />
          </>
        ) : unconfirmed ? (
          <>
            <Message tone="error">
              {error ?? 'The save is awaiting confirmation.'}
            </Message>
            {movementSummary}
            <Text style={styles.body}>
              {formula?.name} · {unconfirmed.movedOn}
            </Text>
            <AppButton
              label="Retry submission"
              onPress={() => void submit()}
              pending={pending}
              disabled={refreshing}
            />
          </>
        ) : setupError ||
          (setup && (!setup.formulas.length || !setup.sheds.length)) ? (
          <>
            <Message tone={setupError ? 'error' : undefined}>
              {setupError
                ? 'Could not load feed formulas and sheds.'
                : 'Ask an administrator to set up a feed formula and shed in the web dashboard.'}
            </Message>
            <AppButton
              label="Reload formulas and sheds"
              variant="secondary"
              disabled={refreshing}
              onPress={() => {
                setSetup(null);
                setSetupError(false);
                setSetupRetry((current) => current + 1);
              }}
            />
          </>
        ) : !setup ? (
          <>
            <ActivityIndicator color={colors.greenDark} />
            <Text accessibilityLiveRegion="polite" style={styles.body}>
              Loading formulas and sheds…
            </Text>
          </>
        ) : (
          <>
            <AppButton
              label={
                formula
                  ? `Feed formula: ${formula.name}`
                  : 'Choose a feed formula'
              }
              onPress={() => setPicker('formulas')}
              disabled={pending || refreshing}
              variant="secondary"
            />
            <AppButton
              label={shed ? `Shed: ${shed.name}` : 'Choose a shed'}
              onPress={() => setPicker('sheds')}
              disabled={pending || refreshing}
              variant="secondary"
            />
            {!isReturn && formula && (
              <Text style={styles.body}>
                {stock?.quantityKg ?? '0'} kg available at the mill
              </Text>
            )}
            {isReturn && (
              <Text style={styles.body}>
                Enter only the unused feed being returned from the shed.
              </Text>
            )}
            <DateField
              label="Movement date"
              value={draft.movedOn}
              disabled={pending || refreshing}
              onChange={(value) => edit('movedOn', value)}
            />
            <FormField
              label="Weight (kg)"
              value={draft.quantityKg}
              keyboardType="decimal-pad"
              maxLength={40}
              editable={!pending && !refreshing}
              onChangeText={(value) => edit('quantityKg', value)}
            />
          </>
        )}
      </ScrollView>
      {showingForm && (
        <View style={styles.footer}>
          {error && <Message tone="error">{error}</Message>}
          {movementSummary}
          {checkingAvailability &&
            (currentAvailability?.quantityKg === null ? (
              <AppButton
                label="Retry loading returnable weight"
                variant="secondary"
                disabled={pending || refreshing}
                onPress={() => setAvailabilityAttempt((attempt) => attempt + 1)}
              />
            ) : (
              <Text accessibilityLiveRegion="polite" style={styles.route}>
                {currentAvailability
                  ? `${currentAvailability.quantityKg} kg available to return`
                  : 'Checking returnable weight…'}
              </Text>
            ))}
          <AppButton
            label={isReturn ? 'Save return' : 'Save transfer'}
            onPress={() => void submit()}
            pending={pending}
            disabled={refreshing}
          />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, padding: 20, paddingBottom: 32 },
  title: workTitle,
  screen: { flex: 1 },
  footer: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
  },
  summary: { ...panel, backgroundColor: colors.greenWash, padding: 10, gap: 3 },
  route: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  amount: { color: colors.greenDark, fontSize: 17, fontWeight: '700' },

  body: { color: colors.muted, fontSize: 15, lineHeight: 22 },
});
