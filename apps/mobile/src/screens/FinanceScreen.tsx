import { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { ApiClient } from '@poultry/api-client';
import {
  postingKinds,
  brokerAmountSchema,
  type BrokerStatement,
  type FinanceQuery,
  type FinanceData,
  type PostingReview,
} from '@poultry/validation';
import {
  afterPayment,
  balanceLabel,
  correctionPreview,
  brokerageMethods,
} from '@poultry/validation/quantities';
import { AppButton } from '../components/AppButton';
import { TaskScreen } from '../components/TaskScreen';
import { Message } from '../components/Message';
import { ChoiceField } from '../components/ChoiceField';
import { FormField } from '../components/FormField';
import { DateField } from '../components/DateField';
import { farmDate } from '../farm/date';
import { colors, panel } from '../theme';
import { financeJobs } from './operation-store';
import type { FinanceWrite, PaymentDraft } from '../farm/finance-recovery';

const titles = {
  brokerLedger: 'Brokers and payments',
  customerLedger: 'Sales and payments',
  materialLedger: 'Ingredient purchases',
  financeChanges: 'Review corrections',
};
const kinds = [
  'broker_payments',
  'ingredient_purchases',
  'customer_payments',
] as const;
type Kind = (typeof kinds)[number];
type Choice = { id: string; name: string };
type Props = {
  api: ApiClient;
  owner: string;
  permissions: string[];
  task: keyof typeof titles;
  onClose: () => void;
  refreshError: string | null;
  onVerify: () => Promise<void>;
};
type Save = (input: FinanceWrite) => void;
const errorText = (e: unknown) =>
  e instanceof Error ? e.message : 'Check your connection and try again.';

export function FinanceScreen({
  api,
  owner,
  permissions,
  task,
  onClose,
  refreshError,
  onVerify,
}: Props) {
  const today = farmDate();
  const [from, setFrom] = useState(today.slice(0, 8) + '01');
  const [to, setTo] = useState(today);
  const [brokers, setBrokers] = useState<Choice[]>([]);
  const [brokerId, selectBroker] = useState('');
  const [customer, setCustomer] = useState('');
  const [kind, setKind] = useState<Kind>('broker_payments');
  const [history, setHistory] = useState(false);
  const [reviewId, setReviewId] = useState('');
  const [offset, setOffset] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [page, setPage] = useState<FinanceData>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<FinanceWrite | null>(null);
  const locked = useRef(false);
  const exporting = useRef<AbortController | null>(null);
  const file = useRef<File | null>(null);
  const read = permissions.includes('brokers.read');
  const manage = permissions.includes('brokers.manage');
  const pay = permissions.includes('brokers.pay');
  const canResume =
    pending?.action === 'posting'
      ? task === 'financeChanges'
      : task === 'brokerLedger' && pay && read;
  const broker = brokers.find((row) => row.id === brokerId);
  const showDates = task !== 'brokerLedger' || (read && !!broker);
  const view =
    task === 'customerLedger'
      ? 'sales'
      : task === 'materialLedger'
        ? 'ingredient'
        : task === 'brokerLedger'
          ? 'broker'
          : 'changes';
  const query: FinanceQuery = {
    view,
    from,
    to,
    offset,
    ...(view === 'broker'
      ? { id: brokerId }
      : view === 'sales' && customer
        ? { id: customer }
        : view === 'changes'
          ? { kind, ...(history ? { history: 'yes' as const } : {}) }
          : {}),
  };
  const key = JSON.stringify(
    reviewId ? { view: 'review', kind, id: reviewId } : query,
  );
  function reload() {
    setRefresh((n) => n + 1);
  }
  function reset() {
    setPage(undefined);
    setNotice('');
    setOffset(0);
  }
  useEffect(
    () => () => {
      exporting.current?.abort();
      if (file.current?.exists) file.current.delete();
    },
    [],
  );
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      setError('');
      setLoading(true);
      setPage(undefined);
      if (refreshError) return;
      const saved = await financeJobs.read(owner);
      if (signal.aborted) return;
      setPending(saved);
      const input: FinanceQuery = JSON.parse(key);
      if (input.view === 'broker') {
        const directory = await api.getFinance(
          { view: 'directory' },
          { signal },
        );
        if (signal.aborted || directory.view !== 'directory') return;
        setBrokers(directory.brokers);
        if (!directory.brokers.some((b) => b.id === input.id)) {
          selectBroker(directory.brokers[0]?.id ?? '');
          return;
        }
        if (!read) return;
      }
      if (input.from && input.to && input.from > input.to)
        throw Error('Choose an end date on or after the start date.');
      const result = await api.getFinance(input, { signal });
      if (!signal.aborted) setPage(result);
    }
    void load()
      .catch((e) => {
        if (!signal.aborted) setError(errorText(e));
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [key, api, owner, read, refresh, refreshError]);
  async function save(input: FinanceWrite) {
    if (locked.current || refreshError) return;
    locked.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const id = await financeJobs.send(api, owner, input);
      setPending(null);
      setNotice('Saved · #' + id.slice(0, 8));
      if (input.action === 'broker') selectBroker(id);
      setReviewId('');
      setOffset(0);
      reload();
    } catch (e) {
      setError(errorText(e));
      try {
        setPending(await financeJobs.read(owner));
      } catch {
        setError('Check saved entries before retrying.');
      }
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  async function download(share: boolean, reportQuery: FinanceQuery = query) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      const controller = new AbortController();
      exporting.current = controller;
      const bytes = await api.financePdf(reportQuery, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (file.current?.exists) file.current.delete();
      const report = new File(
        Paths.cache,
        reportQuery.view + '-' + randomUUID() + '.pdf',
      );
      file.current = report;
      await report.write(bytes);
      if (!share && (await report.canPreview())) await report.preview();
      else if (await Sharing.isAvailableAsync())
        await Sharing.shareAsync(report.uri, {
          mimeType: 'application/pdf',
          UTI: 'com.adobe.pdf',
        });
      else throw Error('No PDF viewer available.');
    } catch (e) {
      setError(errorText(e));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  const count =
    page?.view === 'broker'
      ? page.statement.count
      : page?.view === 'sales'
        ? page.sales.count
        : page?.view === 'changes'
          ? page.list.count
          : page?.view === 'ingredient'
            ? page.count
            : 0;
  const close = () => {
    if (reviewId) {
      setReviewId('');
      setError('');
    } else onClose();
  };
  return (
    <TaskScreen
      title={reviewId ? 'Review entry' : titles[task]}
      backLabel={reviewId ? 'Back to records' : 'Back to Work'}
      onBack={close}
      disabled={busy}
    >
      {refreshError ? (
        <>
          <Message tone="error">{refreshError}</Message>
          <AppButton label="Verify account" onPress={() => void onVerify()} />
        </>
      ) : (
        <>
          {notice && <Message tone="success">{notice}</Message>}
          {error && <Message tone="error">{error}</Message>}
          {pending &&
            !canResume &&
            (view === 'changes' || view === 'broker') && (
              <Message tone="warning">
                {'Check your pending entry in ' +
                  (pending.action === 'posting'
                    ? 'Review financial corrections'
                    : 'Brokers and payments') +
                  ' before recording a new one.'}
              </Message>
            )}
          {pending && canResume && (
            <View style={styles.card}>
              <Message tone="warning">
                {'Unconfirmed ' +
                  (pending.action === 'pay'
                    ? 'payment of ₹' + pending.amount + ' on ' + pending.paidOn
                    : 'correction') +
                  ' · Check the ledger before retrying.'}
              </Message>
              <AppButton
                label="Retry original submission"
                disabled={busy}
                onPress={() => void save(pending)}
              />
              <AppButton
                variant="secondary"
                label="I checked the records"
                disabled={busy}
                onPress={() =>
                  Alert.alert(
                    'Clear this saved attempt?',
                    'This only clears the local retry. It does not change the ledger.',
                    [
                      { text: 'Keep', style: 'cancel' },
                      {
                        text: 'Clear retry',
                        onPress: () =>
                          void financeJobs
                            .clear(owner)
                            .then(() => {
                              setPending(null);
                              reload();
                            })
                            .catch((e) => setError(errorText(e))),
                      },
                    ],
                  )
                }
              />
            </View>
          )}
          <View pointerEvents={busy ? 'none' : 'auto'} style={styles.stack}>
            {!reviewId && (
              <>
                {view === 'broker' && (
                  <>
                    {!!brokers.length && (
                      <ChoiceField
                        label="Broker"
                        value={brokerId}
                        placeholder="Choose broker"
                        options={brokers}
                        onChange={(id) => {
                          reset();
                          selectBroker(id);
                        }}
                      />
                    )}
                    {!loading && !brokers.length && !error && (
                      <Message>No brokers recorded.</Message>
                    )}
                    {manage && !pending && (
                      <BrokerSetup
                        key={brokerId + refresh}
                        broker={broker}
                        save={save}
                      />
                    )}
                  </>
                )}
                {view === 'changes' && (
                  <>
                    <ChoiceField
                      label="Record type"
                      value={kind}
                      options={kinds.map((id) => ({
                        id,
                        name: postingKinds[id],
                      }))}
                      placeholder="Choose type"
                      onChange={(id) => {
                        reset();
                        setKind(id as Kind);
                      }}
                    />
                    <AppButton
                      variant="secondary"
                      label={
                        history
                          ? 'View active entries'
                          : 'View reversal history'
                      }
                      onPress={() => {
                        reset();
                        setHistory(!history);
                      }}
                    />
                  </>
                )}
                {page?.view === 'sales' && (
                  <ChoiceField
                    label="Customer"
                    value={customer || 'all'}
                    options={[
                      { id: 'all', name: 'All customers' },
                      ...page.sales.choices,
                    ]}
                    placeholder="All customers"
                    onChange={(id) => {
                      reset();
                      setCustomer(id === 'all' ? '' : id);
                    }}
                  />
                )}
                {showDates && (
                  <View style={styles.card}>
                    <DateField
                      label="From"
                      value={from}
                      onChange={(v) => {
                        reset();
                        setFrom(v);
                      }}
                    />
                    <DateField
                      label="To"
                      value={to}
                      onChange={(v) => {
                        reset();
                        setTo(v);
                      }}
                    />
                  </View>
                )}
              </>
            )}
            <AppButton
              variant="secondary"
              label="Refresh records"
              onPress={reload}
              pending={loading}
            />
            {page && view !== 'changes' && (
              <View style={styles.row}>
                <AppButton
                  variant="secondary"
                  label="Open PDF"
                  onPress={() => void download(false)}
                />
                <AppButton
                  variant="secondary"
                  label="Share PDF"
                  onPress={() => void download(true)}
                />
              </View>
            )}
            {page?.view === 'sales' && !customer && (
              <View style={styles.row}>
                <AppButton
                  variant="secondary"
                  label="Open receivables PDF"
                  onPress={() =>
                    void download(false, { view: 'receivables', from, to })
                  }
                />
                <AppButton
                  variant="secondary"
                  label="Share receivables PDF"
                  onPress={() =>
                    void download(true, { view: 'receivables', from, to })
                  }
                />
              </View>
            )}
            {page?.view === 'broker' && broker && (
              <BrokerRows
                key={brokerId + refresh}
                broker={broker}
                owner={owner}
                statement={page.statement}
                save={!pending && pay ? save : undefined}
              />
            )}
            {page?.view === 'sales' && (
              <>
                <View style={styles.card}>
                  {page.sales.summary.map((s, i, all) =>
                    i % 2 === 0 ? (
                      <Text style={styles.heading} key={s}>
                        {s} · ₹{all[i + 1]}
                      </Text>
                    ) : null,
                  )}
                </View>
                {page.sales.entries.map(
                  (r) =>
                    'amount' in r && (
                      <View style={styles.card} key={r.id}>
                        <Text style={styles.heading}>
                          {r.customer} · ₹{r.amount}
                        </Text>
                        <Text style={styles.body}>
                          {r.day} · {r.kind} · Sale #{r.sale_id.slice(0, 8)}
                        </Text>
                        {r.outstanding !== null && (
                          <Text style={styles.body}>
                            Outstanding ₹{r.outstanding} · Due {r.due_on}
                          </Text>
                        )}
                        {!!r.remarks && (
                          <Text style={styles.body}>{r.remarks}</Text>
                        )}
                      </View>
                    ),
                )}
              </>
            )}
            {page?.view === 'ingredient' &&
              page.entries.map((r) => (
                <View style={styles.card} key={r.id}>
                  <Text style={styles.heading}>
                    {r.ingredient} · {r.quantity_kg} kg
                  </Text>
                  <Text style={styles.body}>
                    {r.purchased_on} · {r.supplier} · Material ₹
                    {r.material_cost}
                  </Text>
                  {!!r.broker && (
                    <Text style={styles.body}>
                      {r.broker} · Brokerage ₹{r.brokerage}
                    </Text>
                  )}
                  <Text style={styles.heading}>
                    Stock cost ₹{r.purchase_cost}
                  </Text>
                </View>
              ))}
            {page?.view === 'changes' &&
              page.list.entries.map((r) => (
                <View key={r.id} style={styles.card}>
                  <Text style={styles.heading}>{r.label}</Text>
                  <Text style={styles.body}>
                    {r.booked} · #{r.id.slice(0, 8)}
                  </Text>
                  {history ? (
                    <Text style={styles.body}>
                      {r.actor} · {r.reason} ·{' '}
                      {r.replacement ? 'Replaced' : 'Reversed'}
                    </Text>
                  ) : (
                    <AppButton
                      label="Review"
                      onPress={() => {
                        setNotice('');
                        setReviewId(r.id);
                      }}
                    />
                  )}
                </View>
              ))}
            {page?.view === 'review' && !pending && (
              <Change
                key={page.review.token}
                review={page.review}
                save={save}
              />
            )}
            {page && !reviewId && (
              <>
                {!count && <Message>No entries in this period.</Message>}
                {count > 0 && (
                  <Text style={styles.body}>
                    {offset + 1}–{Math.min(offset + 50, count)} of {count}
                  </Text>
                )}
                {offset > 0 && (
                  <AppButton
                    label="Newer"
                    onPress={() => setOffset(Math.max(0, offset - 50))}
                  />
                )}
                {offset + 50 < count && (
                  <AppButton
                    label="Older"
                    onPress={() => setOffset(offset + 50)}
                  />
                )}
              </>
            )}
          </View>
          {busy && <Message>Working…</Message>}
        </>
      )}
    </TaskScreen>
  );
}

function BrokerSetup({ broker, save }: { broker?: Choice; save: Save }) {
  const [mode, setMode] = useState<'new' | 'edit'>();
  const [name, setName] = useState('');
  return (
    <View style={styles.stack}>
      <View style={styles.row}>
        <AppButton
          label="Add broker"
          variant="secondary"
          onPress={() => {
            setName('');
            setMode('new');
          }}
        />
        {broker && (
          <AppButton
            label="Rename broker"
            variant="secondary"
            onPress={() => {
              setName(broker.name);
              setMode('edit');
            }}
          />
        )}
      </View>
      {mode && (
        <View style={styles.card}>
          <FormField
            label="Broker name"
            value={name}
            maxLength={120}
            onChangeText={setName}
          />
          <AppButton
            label="Save broker"
            disabled={!name.trim()}
            onPress={() =>
              save({
                action: 'broker',
                name: name.trim(),
                id: mode === 'edit' ? broker?.id : undefined,
              })
            }
          />
          <AppButton
            label="Cancel"
            variant="secondary"
            onPress={() => setMode(undefined)}
          />
        </View>
      )}
    </View>
  );
}

function BrokerRows({
  owner,
  broker,
  statement: s,
  save,
}: {
  owner: string;
  broker: Choice;
  statement: BrokerStatement;
  save?: Save;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<PaymentDraft>({
    amount: '',
    remarks: '',
    paidOn: farmDate(),
  });
  const { amount, remarks, paidOn } = draft;
  const [ready, setReady] = useState(false);
  const [draftError, setDraftError] = useState('');
  const canPay = !!save;
  useEffect(() => {
    if (!canPay) return;
    let active = true;
    void financeJobs
      .readDraft(owner, broker.id)
      .then((saved) => {
        if (!active) return;
        if (saved) {
          setDraft(saved);
          setOpen(true);
        }
        setReady(true);
      })
      .catch(() => {
        if (active)
          setDraftError(
            'Cannot read the saved payment. Refresh and try again.',
          );
      });
    return () => {
      active = false;
    };
  }, [canPay, owner, broker.id]);
  function update(patch: Partial<PaymentDraft> | null) {
    const value = patch ? { ...draft, ...patch } : null;
    setDraft(value ?? { amount: '', remarks: '', paidOn: farmDate() });
    void financeJobs
      .editDraft(owner, broker.id, value)
      .then(() => setDraftError(''))
      .catch(() =>
        setDraftError('Could not update the payment draft on this device.'),
      );
  }
  const valid = brokerAmountSchema.safeParse(amount).success;
  const next = valid ? afterPayment(s.current, amount) : undefined;
  function submit() {
    if (!save || !next) return;
    const advance = next.startsWith('-');
    const post = () =>
      save({
        action: 'pay',
        brokerId: broker.id,
        amount,
        remarks,
        paidOn,
        submissionId: randomUUID(),
        ...(advance ? { confirmedBalance: s.current } : {}),
      });
    Alert.alert(
      advance ? 'Warning · Advance payment' : 'Record payment?',
      broker.name +
        ' · ₹' +
        amount +
        '\nAfter payment · ' +
        balanceLabel(next) +
        (advance
          ? '\nThe advance will carry forward to future brokerage.'
          : ''),
      [
        { text: 'Cancel', style: 'cancel' },
        { text: advance ? 'Confirm advance' : 'Confirm', onPress: post },
      ],
    );
  }
  return (
    <>
      <View style={styles.card}>
        <Text style={styles.heading}>
          {s.name} · {balanceLabel(s.current)}
        </Text>
        <Text style={styles.body}>
          Opening · {balanceLabel(s.opening)}
          {'\n'}Brokerage ₹{s.charged} · Paid ₹{s.paid}
          {'\n'}Closing · {balanceLabel(s.closing)}
        </Text>
        {!!draftError && <Message tone="error">{draftError}</Message>}
        {save && ready && (
          <AppButton
            variant={open ? 'secondary' : 'primary'}
            label={open ? 'Cancel payment' : 'Record broker payment'}
            onPress={() => {
              if (open) update(null);
              setOpen(!open);
            }}
          />
        )}
        {open && save && (
          <>
            <DateField
              label="Payment date"
              value={paidOn}
              onChange={(paidOn) => update({ paidOn })}
            />
            <FormField
              label="Payment amount (₹)"
              value={amount}
              onChangeText={(amount) => update({ amount })}
              maxLength={40}
              keyboardType="decimal-pad"
            />
            <FormField
              label="Remarks (optional)"
              value={remarks}
              onChangeText={(remarks) => update({ remarks })}
              maxLength={500}
              multiline
            />
            {next ? (
              <Message tone={next.startsWith('-') ? 'warning' : 'info'}>
                {'After payment · ' + balanceLabel(next)}
              </Message>
            ) : (
              !!amount && (
                <Message tone="error">
                  Use a positive amount with at most two decimals.
                </Message>
              )
            )}
            <AppButton
              label="Review payment"
              disabled={!valid}
              onPress={submit}
            />
          </>
        )}
      </View>
      {s.entries.map((r) => (
        <View key={r.id} style={styles.card}>
          <Text style={styles.heading}>
            {r.payment ? 'Paid' : 'Brokerage'} ₹{r.amount} ·{' '}
            {balanceLabel(r.balance)}
          </Text>
          <Text style={styles.body}>
            {r.day} · {r.detail} · #{r.id.slice(0, 8)}
          </Text>
          {!!r.remarks && <Text style={styles.body}>{r.remarks}</Text>}
        </View>
      ))}
    </>
  );
}
function Change({ review, save }: { review: PostingReview; save: Save }) {
  const root = review.entries[0];
  const [replace, setReplace] = useState(true);
  const [fields, setFields] = useState(review.fields);
  const [reason, setReason] = useState('');
  const preview = correctionPreview(
    review.brokerEffect,
    replace ? fields : null,
  );
  function confirm() {
    Alert.alert(
      replace ? 'Replace this entry?' : 'Reverse this entry?',
      root.label +
        '\n' +
        preview +
        '\nThis changes the ledger. No money is transferred.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          onPress: () =>
            save({
              action: 'posting',
              id: root.id,
              kind: root.kind,
              submissionId: randomUUID(),
              token: review.token,
              fields: replace ? fields : null,
              reason,
            }),
        },
      ],
    );
  }
  return (
    <View style={styles.card}>
      {review.entries.map((r) => (
        <Text key={r.id} style={styles.heading}>
          {r.booked} · {r.label}
        </Text>
      ))}
      <ChoiceField
        label="Action"
        value={replace ? 'replace' : 'reverse'}
        options={[
          { id: 'replace', name: 'Replace with corrected entry' },
          { id: 'reverse', name: 'Reverse entry' },
        ]}
        placeholder="Choose action"
        onChange={(v) => setReplace(v === 'replace')}
      />
      {replace &&
        Object.entries(fields).map(([k, v]) => {
          const label =
            k.replaceAll('_', ' ') + ' · was ' + (review.fields[k] || 'empty');
          const edit = (value: string) => setFields({ ...fields, [k]: value });
          return k.endsWith('_on') ? (
            <DateField key={k} label={label} value={v} onChange={edit} />
          ) : k === 'brokerage_method' ? (
            <ChoiceField
              key={k}
              label={label}
              options={brokerageMethods}
              value={v}
              placeholder="Choose method"
              onChange={edit}
            />
          ) : (
            <FormField
              key={k}
              label={label}
              value={v}
              onChangeText={edit}
              maxLength={k === 'remarks' ? 500 : 40}
              keyboardType={k === 'remarks' ? 'default' : 'decimal-pad'}
            />
          );
        })}
      {!!preview && <Message tone="warning">{preview}</Message>}
      <FormField
        label="Reason for change"
        multiline
        maxLength={500}
        value={reason}
        onChangeText={setReason}
      />
      <AppButton
        label="Review change"
        variant="danger"
        disabled={
          !reason.trim() ||
          (replace && JSON.stringify(fields) === JSON.stringify(review.fields))
        }
        onPress={confirm}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  card: { ...panel, padding: 16, gap: 12 },
  stack: { gap: 14 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  heading: { fontSize: 17, color: colors.ink, fontWeight: '700' },
  body: { fontSize: 15, color: colors.muted },
});
