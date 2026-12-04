import { randomUUID } from 'expo-crypto';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
} from 'react-native';
import { ApiClientError, type ApiClient } from '@poultry/api-client';
import {
  feedDistributionRequestSchema,
  type FeedDistributionRequest,
  type FeedMovementSetup,
} from '@poultry/validation';
import { AppButton } from '../components/AppButton';
import { FormField } from '../components/FormField';
import { Message } from '../components/Message';
import { farmDate } from '../farm/date';
import { colors, screenTitle } from '../theme';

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
  const posting = useRef(false);
  const needsVerification = !!refreshError;
  const isReturn = direction === 'return';
  const title = isReturn
    ? 'Return unused feed to mill'
    : 'Transfer feed to shed';
  const formula = setup?.formulas.find(({ id }) => id === draft.formulaId);
  const shed = setup?.sheds.find(({ id }) => id === draft.shedId);
  const stock = setup?.millStock.find(({ id }) => id === draft.formulaId);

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
        'Choose a formula and shed, enter a valid date (YYYY-MM-DD), and enter a positive weight in kg.',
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
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <AppButton
        label="Back to Today"
        onPress={back}
        disabled={pending}
        variant="secondary"
      />
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {receipt ? (
        <>
          <Message tone="success">Feed movement recorded.</Message>
          <Text style={styles.body}>
            {draft.quantityKg.trim()} kg · {formula?.name} · {shed?.name}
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
          <Text style={styles.body}>
            {formula?.name} · {shed?.name} · {unconfirmed.movedOn} ·{' '}
            {unconfirmed.quantityKg} kg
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
          <FormField
            label="Movement date (YYYY-MM-DD)"
            value={draft.movedOn}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={10}
            editable={!pending && !refreshing}
            onChangeText={(value) => edit('movedOn', value)}
          />
          <FormField
            label="Weight (kg)"
            value={draft.quantityKg}
            keyboardType="decimal-pad"
            maxLength={40}
            editable={!pending && !refreshing}
            onChangeText={(value) => edit('quantityKg', value)}
          />
          {error && <Message tone="error">{error}</Message>}
          <AppButton
            label={isReturn ? 'Record return' : 'Record transfer'}
            onPress={() => void submit()}
            pending={pending}
            disabled={refreshing}
          />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, padding: 20, paddingBottom: 32 },
  title: screenTitle,
  body: { color: colors.muted, fontSize: 15, lineHeight: 22 },
});
