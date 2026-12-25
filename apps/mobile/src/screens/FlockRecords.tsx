import { useState, useEffect } from 'react';
import { Text, View, StyleSheet } from 'react-native';
import type { ApiClient } from '@poultry/api-client';
import type {
  FlockList,
  HenDayReport,
  FarmSetupRecord,
  FlockStages,
} from '@poultry/validation';
import { TaskScreen } from '../components/TaskScreen';
import { AppButton } from '../components/AppButton';
import { ChoiceField } from '../components/ChoiceField';
import { DateField } from '../components/DateField';
import { FormField } from '../components/FormField';
import { Message } from '../components/Message';
import { FarmSubmission, type AccessProps } from '../components/FarmSubmission';
import {
  prepareChicks,
  prepareStage,
  henDayQuery,
  type StageRequest,
  type ChickRequest,
} from '../farm/flock-records';
import { stageChoices, loadPurchaseSuppliers } from '../farm/flock-arrival';
import { farmDate } from '../farm/date';
import { colors, panel } from '../theme';

interface Props extends AccessProps {
  apiClient: ApiClient;
  flock: FlockList['flocks'][number];
  onClose: () => void;
}
export function FlockStageScreen({
  apiClient,
  flock,
  onClose,
  canChange,
  ...access
}: Props & { canChange: boolean }) {
  const [history, setHistory] = useState<FlockStages | 'error' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [stage, setStage] = useState('');
  const [custom, setCustom] = useState('');
  useEffect(() => {
    if (access.refreshError) return;
    const controller = new AbortController();
    const { signal } = controller;
    void apiClient.listFlockStages(flock.id, { signal }).then(
      (rows) => {
        if (!signal.aborted) setHistory(rows);
      },
      () => {
        if (!signal.aborted) setHistory('error');
      },
    );
    return () => controller.abort();
  }, [apiClient, flock.id, attempt, access.refreshError]);
  const records = (
    <>
      <Text style={styles.heading}>{flock.batchCode} · All sheds</Text>
      {history === 'error' ? (
        <>
          <Message tone="error">Could not load stage history.</Message>
          <AppButton
            label="Retry history"
            variant="secondary"
            onPress={() => {
              setHistory(null);
              setAttempt((n) => n + 1);
            }}
          />
        </>
      ) : !history ? (
        <Message>Loading stages…</Message>
      ) : !history.length ? (
        <Message>No stage recorded.</Message>
      ) : (
        <View style={styles.card}>
          <Text style={styles.heading}>Current stage · {history[0].stage}</Text>
          <Text style={styles.body}>Recent entries · India time</Text>
          {history.map((row) => (
            <Text key={row.id} style={styles.body}>
              {row.stage} ·{' '}
              {new Date(row.recordedAt).toLocaleString('en-IN', {
                timeZone: 'Asia/Kolkata',
              })}
            </Text>
          ))}
        </View>
      )}
    </>
  );
  if (!canChange)
    return (
      <TaskScreen
        title="Flock stages"
        backLabel="Back to flock"
        onBack={onClose}
      >
        {access.refreshError ? (
          <AppButton
            label="Verify account"
            pending={access.refreshing}
            onPress={() => void access.onVerify()}
          />
        ) : (
          records
        )}
      </TaskScreen>
    );
  return (
    <FarmSubmission<StageRequest>
      {...access}
      title="Flock stages"
      backLabel="Back to flock"
      changed={!!stage}
      onClose={onClose}
      prepare={(id) =>
        prepareStage(flock.id, stage === 'Custom' ? custom : stage, id)
      }
      post={(request, signal) =>
        apiClient.recordFlockHealth(request, { signal })
      }
      describe={(request) =>
        flock.batchCode + ' · ' + request.stage + ' · All sheds'
      }
      submitLabel="Save stage"
    >
      {(locked) => (
        <>
          {records}
          <Text style={styles.body}>
            A stage change applies to the whole flock. Bird counts stay the
            same.
          </Text>
          <ChoiceField
            label="New stage"
            value={stage}
            options={[...stageChoices, 'Custom'].map((name) => ({
              id: name,
              name,
            }))}
            onChange={setStage}
            placeholder="Choose stage"
            disabled={locked}
          />
          {stage === 'Custom' && (
            <FormField
              label="Custom stage name"
              value={custom}
              maxLength={120}
              editable={!locked}
              onChangeText={setCustom}
            />
          )}
        </>
      )}
    </FarmSubmission>
  );
}

export function ChickPurchaseScreen({
  apiClient,
  flock,
  onClose,
  ...access
}: Props) {
  const [suppliers, setSuppliers] = useState<
    FarmSetupRecord[] | 'error' | null
  >(null);
  const [attempt, setAttempt] = useState(0);
  const [supplier, setSupplier] = useState('');
  const [date, setDate] = useState(flock.arrivalDate);
  const [cost, setCost] = useState('');
  useEffect(() => {
    if (access.refreshError) return;
    const controller = new AbortController();
    const { signal } = controller;
    void loadPurchaseSuppliers(apiClient, signal).then(
      (rows) => {
        if (!signal.aborted) setSuppliers(rows);
      },
      () => {
        if (!signal.aborted) setSuppliers('error');
      },
    );
    return () => controller.abort();
  }, [apiClient, access.refreshError, attempt]);
  const selected =
    Array.isArray(suppliers) && suppliers.find((s) => s.id === supplier);
  return (
    <FarmSubmission<ChickRequest>
      {...access}
      title="Link chick purchase"
      backLabel="Back to flock"
      changed={!!(supplier || cost || date !== flock.arrivalDate)}
      onClose={onClose}
      disabled={!selected}
      prepare={(id) => prepareChicks(flock.id, supplier, date, cost, id)}
      post={(request, signal) =>
        apiClient.recordOtherPurchase(request, { signal })
      }
      describe={(request) =>
        flock.batchCode +
        ' · ' +
        (selected ? selected.name : supplier) +
        ' · ' +
        request.purchasedOn +
        ' · ₹' +
        request.purchaseCost
      }
      submitLabel="Link purchase"
    >
      {(locked) => (
        <>
          <Text style={styles.heading}>
            {flock.batchCode} · {flock.birdsHoused} birds housed
          </Text>
          <Text style={styles.body}>
            Link a purchase only if it was left out at arrival. This will not
            add birds.
          </Text>
          {!suppliers ? (
            <Message>Loading suppliers…</Message>
          ) : suppliers === 'error' || !suppliers.length ? (
            <>
              <Message tone="error">
                {suppliers === 'error'
                  ? 'Could not load suppliers.'
                  : 'No suppliers configured.'}
              </Message>
              <AppButton
                label="Reload suppliers"
                onPress={() => {
                  setSuppliers(null);
                  setAttempt((n) => n + 1);
                }}
              />
            </>
          ) : (
            <ChoiceField
              label="Chick supplier"
              options={suppliers}
              value={supplier}
              placeholder="Choose supplier"
              onChange={setSupplier}
              disabled={locked}
            />
          )}
          <DateField
            label="Purchase date"
            value={date}
            onChange={setDate}
            disabled={locked}
          />
          <FormField
            label="Purchase cost (₹)"
            defaultValue={cost}
            autoCorrect={false}
            autoCapitalize="none"
            keyboardType="decimal-pad"
            editable={!locked}
            onChangeText={setCost}
          />
        </>
      )}
    </FarmSubmission>
  );
}

export function HenDayScreen({
  apiClient,
  flock,
  onClose,
  shed,
  refreshing,
  refreshError,
  onVerify,
}: Props & { shed: FarmSetupRecord }) {
  const [date, setDate] = useState(farmDate);
  const [count, setCount] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [report, setReport] = useState<HenDayReport | 'error' | null>(null);
  const query = henDayQuery(shed.id, date, count);
  const hens = query?.liveLayingHens;
  const valid = !!query;
  useEffect(() => {
    if (!valid || refreshError) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(() => {
      void apiClient
        .getHenDayReport(
          flock.id,
          { shedId: shed.id, date, liveLayingHens: hens },
          { signal },
        )
        .then(
          (data) => {
            if (!signal.aborted) setReport(data);
          },
          () => {
            if (!signal.aborted) setReport('error');
          },
        );
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [apiClient, flock.id, shed.id, date, hens, valid, refreshError, attempt]);
  return (
    <TaskScreen
      title="Hen-day production"
      backLabel="Back to flock"
      onBack={onClose}
    >
      {refreshError ? (
        <AppButton
          label="Verify account"
          pending={refreshing}
          onPress={() => void onVerify()}
        />
      ) : (
        <>
          <Text style={styles.heading}>
            {flock.batchCode} · {shed.name}
          </Text>
          <DateField
            label="Collection date"
            value={date}
            onChange={(value) => {
              setReport(null);
              setCount('');
              setDate(value);
            }}
            disabled={refreshing}
          />
          <FormField
            label="Observed laying hens (optional)"
            autoCorrect={false}
            autoCapitalize="none"
            value={count}
            keyboardType="number-pad"
            editable={!refreshing}
            onChangeText={(value) => {
              if (
                henDayQuery(shed.id, date, value)?.liveLayingHens !== hens ||
                !valid
              )
                setReport(null);
              setCount(value);
            }}
            error={!valid ? 'Enter a whole count of zero or more.' : undefined}
          />
          <Text style={styles.body}>
            Use the observed count for this flock, shed and day. This preview
            does not save the count. Only collections linked to this flock are
            included.
          </Text>
          {valid &&
            (!report ? (
              <Message>Checking collections…</Message>
            ) : report === 'error' ? (
              <Message tone="error">Could not load production.</Message>
            ) : (
              <View style={styles.card}>
                <Text style={styles.heading}>
                  {report.eggsLaid === null
                    ? 'No collection recorded'
                    : report.eggsLaid +
                      ' eggs · ' +
                      report.collectionCount +
                      ' collections'}
                </Text>
                <Text style={styles.body}>
                  {report.ratePercent === null
                    ? 'Rate requires a recorded collection and a positive laying-hen count.'
                    : 'Hen-day rate · ' +
                      report.ratePercent.toLocaleString('en-IN', {
                        maximumFractionDigits: 2,
                      }) +
                      '%'}
                </Text>
              </View>
            ))}
          <AppButton
            label="Refresh production"
            disabled={!valid || refreshing}
            variant="secondary"
            onPress={() => {
              setReport(null);
              setAttempt((n) => n + 1);
            }}
          />
        </>
      )}
    </TaskScreen>
  );
}
const styles = StyleSheet.create({
  heading: { fontSize: 18, color: colors.ink, fontWeight: '700' },
  body: { fontSize: 16, color: colors.muted },
  card: { ...panel, padding: 16, gap: 10 },
});
