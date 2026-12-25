import { CheckpointError } from '../farm/operation-recovery';
import { TaskScreen } from '../components/TaskScreen';
import { isDefiniteRejection, withSubmissionTimeout } from '../farm/submission';
import { randomUUID } from 'expo-crypto';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { ApiClientError, type ApiClient } from '@poultry/api-client';
import {
  flockHealthRequestSchema,
  type FarmSetupRecord,
  type FlockHealthRequest,
  type FlockVaccinationSchedule,
} from '@poultry/validation';
import { AppButton } from '../components/AppButton';
import { DateField } from '../components/DateField';
import { FormField } from '../components/FormField';
import { Message } from '../components/Message';
import { farmDate } from '../farm/date';
import { colors, panel, tones } from '../theme';

type Dose = FlockVaccinationSchedule['doses'][number];
type Vaccination = Extract<FlockHealthRequest, { action: 'vaccination' }>;
type Setup =
  | { kind: 'flock'; schedule: FlockVaccinationSchedule }
  | { kind: 'shed'; vaccines: FarmSetupRecord[]; sheds: FarmSetupRecord[] }
  | { kind: 'error'; verify: boolean };

interface Props {
  initialShedId?: string;
  focusScheduleId?: string;
  returnTo?: string;
  apiClient: ApiClient;
  flock?: { id: string; batchCode: string };
  canRecord: boolean;
  refreshError: string | null;
  refreshing: boolean;
  onClose: () => void;
  onVerify: () => Promise<void>;
}

export function VaccinationScreen({
  initialShedId = '',
  focusScheduleId,
  returnTo,
  apiClient,
  flock,
  canRecord,
  refreshError,
  refreshing,
  onClose,
  onVerify,
}: Props) {
  const [data, setData] = useState<Setup | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [dose, setDose] = useState<Dose | null>(null);
  const [shed, setShed] = useState<FarmSetupRecord | null>(null);
  const [vaccine, setVaccine] = useState<FarmSetupRecord | null>(null);
  const [picker, setPicker] = useState<'shed' | 'vaccine' | null>(null);
  const [date, setDate] = useState(farmDate);
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState<Vaccination | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);
  const posting = useRef(false);
  const flockId = flock?.id;
  const blocked = !!refreshError;

  useEffect(() => {
    if (blocked) return;
    const controller = new AbortController();
    const { signal } = controller;
    const request = flockId
      ? apiClient
          .getFlockVaccinationSchedule(flockId, { signal })
          .then((schedule) => ({ kind: 'flock', schedule }) as const)
      : Promise.all([
          apiClient.listVaccines({ signal }),
          apiClient.listFarmSetup('sheds', { signal }),
        ]).then(
          ([vaccines, sheds]) => ({ kind: 'shed', vaccines, sheds }) as const,
        );
    void request.then(
      (result) => {
        if (signal.aborted) return;
        setData(result);
        if (result.kind === 'shed')
          setShed(
            (current) =>
              result.sheds.find(
                (row) => row.id === (current?.id ?? initialShedId),
              ) ?? null,
          );
      },
      (caught: unknown) => {
        if (!signal.aborted) {
          setData({
            kind: 'error',
            verify:
              caught instanceof ApiClientError &&
              (caught.status === 401 || caught.status === 403),
          });
        }
      },
    );
    return () => controller.abort();
  }, [apiClient, flockId, attempt, blocked, initialShedId]);

  function reload() {
    setData(null);
    setAttempt((previous) => previous + 1);
  }

  function reset() {
    setDose(null);
    setShed(null);
    setVaccine(null);
    setDate(farmDate());
    setRemarks('');
    setError(null);
    setUnconfirmed(null);
    setPicker(null);
  }

  function back() {
    if (posting.current) return;
    if (picker) {
      setPicker(null);
      return;
    }

    const finish = dose ? reset : onClose;
    if (
      !unconfirmed &&
      (!shed || shed.id === initialShedId) &&
      !vaccine &&
      !remarks &&
      date === farmDate()
    ) {
      finish();
      return;
    }
    Alert.alert(
      unconfirmed ? 'Leave an unconfirmed vaccination?' : 'Discard this draft?',
      unconfirmed
        ? 'The vaccination may already be recorded. Review the original submission from the home screen before entering it again.'
        : 'The details you entered will be lost.',
      [
        { text: 'Keep working', style: 'cancel' },
        {
          text: unconfirmed ? 'Leave' : 'Discard draft',
          style: 'destructive',
          onPress: finish,
        },
      ],
    );
  }

  const schedule = data?.kind === 'flock' ? data.schedule : null;
  const activeDose = schedule?.doses.find(({ id }) => id === dose?.id);
  const ready = dose
    ? activeDose && !activeDose.vaccinationDate
    : data?.kind === 'shed';

  async function save() {
    if (!canRecord || blocked || refreshing || posting.current) return;
    let request = unconfirmed;
    if (!request) {
      if (!ready) return;
      if (!dose && (!shed || !vaccine)) {
        setError('Choose a shed and a vaccine.');
        return;
      }
      const input = flockHealthRequestSchema.safeParse({
        action: 'vaccination',
        ...(dose
          ? { flockId, scheduleId: dose.id, vaccineId: dose.vaccineId }
          : { shedId: shed?.id, vaccineId: vaccine?.id }),
        date,
        remarks,
        submissionId: randomUUID(),
      });
      if (!input.success || input.data.action !== 'vaccination') {
        setError('Check the vaccination date and remarks.');
        return;
      }
      request = input.data;
    }
    posting.current = true;
    setPending(true);
    setError(null);
    try {
      const saved = await withSubmissionTimeout((signal) =>
        apiClient.recordFlockHealth(request, { signal }),
      );
      reset();
      setReceipt(saved.id);
      if (flockId) reload();
    } catch (caught) {
      if (caught instanceof CheckpointError) {
        setError(caught.message);
      } else if (!isDefiniteRejection(caught)) {
        setUnconfirmed(request);
        setError(
          'Could not confirm the save. Retry the same submission when connected.',
        );
      } else if (caught.status === 401 || caught.status === 403) {
        setError(
          'Your account could not record this vaccination. Verify access and try again.',
        );
        void onVerify();
      } else if (caught.status === 409) {
        setError(
          'The vaccination conflicts with an existing record. Check the schedule before trying again.',
        );
        if (flockId) reload();
      } else {
        setError(
          'The server rejected this vaccination. Check the details or contact your administrator.',
        );
      }
    } finally {
      posting.current = false;
      setPending(false);
    }
  }

  const locked = pending || refreshing || !!unconfirmed;
  const options =
    data?.kind === 'shed'
      ? picker === 'shed'
        ? data.sheds
        : data.vaccines
      : [];
  const choosing = !blocked && canRecord ? picker : null;

  return (
    <TaskScreen
      key={choosing || dose?.id || receipt || 'vaccinations'}
      title={
        choosing
          ? picker === 'shed'
            ? 'Choose shed'
            : 'Choose vaccine'
          : flock
            ? 'Flock vaccinations'
            : 'Shed vaccination'
      }
      onBack={back}
      backLabel={
        choosing
          ? 'Back to vaccination'
          : dose
            ? 'Back to schedule'
            : flock
              ? returnTo
                ? 'Back to ' + returnTo
                : 'Back to flock counts'
              : 'Back to Work'
      }
      disabled={pending}
    >
      {flock && <Text style={styles.label}>{flock.batchCode}</Text>}
      {refreshError ? (
        <>
          <Message tone="error">{refreshError}</Message>
          <AppButton
            label="Verify account"
            onPress={() => void onVerify()}
            pending={refreshing}
          />
        </>
      ) : choosing ? (
        options.map((option) => (
          <AppButton
            key={option.id}
            label={option.name}
            selected={(picker === 'shed' ? shed : vaccine)?.id === option.id}
            disabled={locked}
            onPress={() => {
              if (picker === 'shed') setShed(option);
              else setVaccine(option);
              setError(null);
              setPicker(null);
            }}
            variant={
              (picker === 'shed' ? shed : vaccine)?.id === option.id
                ? 'primary'
                : 'secondary'
            }
          />
        ))
      ) : (
        <>
          {receipt && (
            <>
              <Message tone="success">Vaccination recorded.</Message>
              <Text selectable style={styles.body}>
                Reference {receipt}
              </Text>
            </>
          )}
          {!data && (
            <>
              <ActivityIndicator color={colors.greenDark} />
              <Text accessibilityLiveRegion="polite" style={styles.body}>
                Loading vaccination information…
              </Text>
            </>
          )}
          {data?.kind === 'error' && (
            <>
              <Message tone="error">
                Could not load vaccination information.
              </Message>
              <AppButton
                label={data.verify ? 'Verify account' : 'Retry loading'}
                pending={refreshing}
                onPress={
                  data.verify ? () => void onVerify().then(reload) : reload
                }
                variant="secondary"
              />
            </>
          )}
          {schedule && !dose && (
            <>
              {!schedule.doses.length && (
                <Message>No vaccine doses have been configured.</Message>
              )}
              {focusScheduleId &&
                !schedule.doses.some((row) => row.id === focusScheduleId) && (
                  <Message>
                    The selected dose is no longer on this schedule.
                  </Message>
                )}
              {[...schedule.doses]
                .sort(
                  (a, b) =>
                    Number(b.id === focusScheduleId) -
                    Number(a.id === focusScheduleId),
                )
                .map((row) => {
                  const statusTone = row.vaccinationDate
                    ? tones.green
                    : row.dueDate && row.dueDate < schedule.asOf
                      ? tones.gold
                      : tones.blue;
                  return (
                    <View key={row.id} style={styles.card}>
                      {row.id === focusScheduleId && (
                        <Text style={styles.body}>
                          Selected dose · Whole flock
                        </Text>
                      )}
                      <Text style={styles.label}>
                        {row.vaccineName} · {row.doseLabel}
                      </Text>
                      <Text
                        style={[
                          styles.doseStatus,
                          {
                            backgroundColor: statusTone.wash,
                            color: statusTone.ink,
                          },
                        ]}
                      >
                        {row.vaccinationDate
                          ? `Recorded ${row.vaccinationDate}`
                          : row.dueDate
                            ? `${row.dueDate < schedule.asOf ? 'Overdue since' : 'Due'} ${row.dueDate}`
                            : 'Due date unavailable'}
                      </Text>
                      {row.reminderVisible &&
                        row.dueDate &&
                        !row.vaccinationDate && (
                          <Text style={styles.body}>Assigned to you</Text>
                        )}
                      {canRecord && !row.vaccinationDate && (
                        <AppButton
                          label="Record dose"
                          accessibilityLabel={`Record dose for ${row.vaccineName}, ${row.doseLabel}`}
                          disabled={refreshing}
                          onPress={() => {
                            setReceipt(null);
                            setDose(row);
                            setDate(farmDate());
                          }}
                          variant="secondary"
                        />
                      )}
                    </View>
                  );
                })}
              <AppButton
                label="Refresh schedule"
                onPress={reload}
                disabled={refreshing}
                variant="secondary"
              />
            </>
          )}
          {data?.kind === 'shed' &&
            (!data.sheds.length || !data.vaccines.length) &&
            !unconfirmed && (
              <Message>
                Ask an administrator to set up a vaccine and a shed in Fieldbook
                settings.
              </Message>
            )}
          {(dose ||
            unconfirmed ||
            (data?.kind === 'shed' &&
              data.sheds.length > 0 &&
              data.vaccines.length > 0)) && (
            <>
              {dose && (
                <Text style={styles.label}>
                  {dose.vaccineName} · {dose.doseLabel}
                </Text>
              )}
              {unconfirmed ? (
                <Text style={styles.body}>
                  {date}
                  {vaccine && shed ? ` · ${vaccine.name} · ${shed.name}` : ''}
                </Text>
              ) : (
                canRecord && (
                  <>
                    {!dose && (
                      <>
                        <AppButton
                          label={shed?.name ?? 'Choose shed'}
                          accessibilityLabel={`Shed, ${shed?.name ?? 'choose'}`}
                          disabled={locked}
                          onPress={() => {
                            setReceipt(null);
                            setPicker('shed');
                          }}
                          variant="secondary"
                        />
                        <AppButton
                          label={vaccine?.name ?? 'Choose vaccine'}
                          accessibilityLabel={`Vaccine, ${vaccine?.name ?? 'choose'}`}
                          disabled={locked}
                          onPress={() => {
                            setReceipt(null);
                            setPicker('vaccine');
                          }}
                          variant="secondary"
                        />
                      </>
                    )}
                    <DateField
                      label="Vaccination date"
                      value={date}
                      disabled={locked}
                      onChange={(value) => {
                        setReceipt(null);
                        setError(null);
                        setDate(value);
                      }}
                    />
                    <FormField
                      label="Remarks (optional)"
                      maxLength={500}
                      multiline
                      value={remarks}
                      editable={!locked}
                      onChangeText={(value) => {
                        setReceipt(null);
                        setError(null);
                        setRemarks(value);
                      }}
                    />
                    {dose && activeDose?.vaccinationDate && (
                      <Message>{`This dose was already recorded on ${activeDose.vaccinationDate}.`}</Message>
                    )}
                  </>
                )
              )}
              {error && <Message tone="error">{error}</Message>}
              {canRecord ? (
                <AppButton
                  label={
                    unconfirmed ? 'Retry submission' : 'Record vaccination'
                  }
                  pending={pending}
                  disabled={refreshing || (!unconfirmed && !ready)}
                  onPress={() => void save()}
                />
              ) : (
                <Message tone="error">
                  Your account cannot record vaccinations.
                </Message>
              )}
            </>
          )}
        </>
      )}
    </TaskScreen>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.ink, fontSize: 18, fontWeight: '600' },
  body: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  doseStatus: {
    alignSelf: 'flex-start',
    borderRadius: 8,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 14,
    fontWeight: '600',
  },
  card: {
    ...panel,
    gap: 10,
  },
});
