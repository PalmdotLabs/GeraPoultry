import {
  materialPreview,
  materialSummary,
  brokerageMethods,
} from '@poultry/validation/quantities';
import { useEffect, useRef, useState } from 'react';
import { Alert, Text, View, StyleSheet } from 'react-native';
import type { ApiClient } from '@poultry/api-client';
import type {
  FarmSetupRecord,
  OperationData,
  OperationView,
} from '@poultry/validation';
import { TaskScreen } from '../components/TaskScreen';
import { FarmSubmission, type AccessProps } from '../components/FarmSubmission';
import { AppButton } from '../components/AppButton';
import { ChoiceField } from '../components/ChoiceField';
import { FormField } from '../components/FormField';
import { DateField } from '../components/DateField';
import { Message } from '../components/Message';
import { loadPurchaseSuppliers } from '../farm/flock-arrival';
import {
  editEntry,
  emptyEntry,
  entries,
  reports,
  terms,
  needsSupplier,
  eggDispatch,
  salePreview,
  prepareOperation,
  postOperation,
  type Draft,
  type Entry,
  type Report,
  type OperationRequest,
} from '../farm/operations';
import type { SavedEntry } from '../farm/operation-recovery';
import { operations } from './operation-store';
import { colors, panel } from '../theme';

interface Props extends AccessProps {
  owner: string;
  apiClient: ApiClient;
  onClose: () => void;
}
type Setup = {
  data: OperationData;
  suppliers: FarmSetupRecord[];
  saved: SavedEntry | null;
};
const isEntry = (view: OperationView): view is Entry => view in entries;
const itemLabels: Record<Entry, string> = {
  ingredient: 'Ingredient',
  medicine: 'Medicine',
  vaccine: 'Vaccine',
  eggPurchase: 'Egg grade',
  paper: '',
  eggSale: 'Egg grade',
  feedSale: 'Feed formula',
  tray: '',
  payment: 'Open sale',
  expense: 'Category',
};

export function OperationsScreen({
  view,
  ...props
}: Props & { view: OperationView }) {
  const { owner, apiClient, onClose, refreshError, refreshing, onVerify } =
    props;
  const [setup, setSetup] = useState<Setup | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  function reload() {
    setSetup(null);
    setError('');
    setAttempt((n) => n + 1);
  }
  useEffect(() => {
    if (refreshError) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      let saved: SavedEntry | null = null;
      if (isEntry(view)) {
        try {
          saved = await operations.read(owner, view);
        } catch {
          if (!signal.aborted)
            setError(
              'Could not read the protected entry. Reconcile it before entering anything again.',
            );
          return;
        }
      }
      const [data, suppliers] = await Promise.all([
        apiClient.getOperation(view, { signal }),
        isEntry(view) && needsSupplier(view)
          ? loadPurchaseSuppliers(apiClient, signal)
          : [],
      ]);
      if (!signal.aborted) {
        setSetup({ data, suppliers, saved });
        setError('');
      }
    }
    void load().catch(() => {
      if (!signal.aborted)
        setError(
          'Could not load current records. Check connectivity and access.',
        );
    });
    return () => controller.abort();
  }, [apiClient, view, owner, attempt, refreshError]);
  if (!error && setup && isEntry(view))
    return <OperationForm {...props} {...setup} view={view} reload={reload} />;
  const title = isEntry(view) ? entries[view] : reports[view];
  return (
    <TaskScreen
      title={title}
      onBack={onClose}
      backLabel={isEntry(view) ? 'Back to Work' : 'Back to Overview'}
    >
      {refreshError ? (
        <>
          <Message tone="error">{refreshError}</Message>
          <AppButton
            label="Verify account"
            onPress={() => void onVerify()}
            pending={refreshing}
          />
        </>
      ) : error ? (
        <>
          <Message tone="error">{error}</Message>
          <AppButton label="Retry" onPress={reload} />
        </>
      ) : !setup ? (
        <Message>Loading current records…</Message>
      ) : (
        <ReportRows view={view as Report} data={setup.data} reload={reload} />
      )}
    </TaskScreen>
  );
}
function ReportRows({
  view,
  data,
  reload,
}: {
  view: Report;
  data: OperationData;
  reload: () => void;
}) {
  const [page, setPage] = useState(1);
  const warnings = data.records.filter((r) => r.alert);
  const records = [...warnings, ...data.records.filter((r) => !r.alert)];
  return (
    <>
      <AppButton label="Refresh" variant="secondary" onPress={reload} />
      {view === 'production' && (
        <>
          <Text style={styles.heading}>Current mill balance</Text>
          {data.items.map((item) => (
            <Text key={item.id} style={styles.body}>
              {item.name} · {item.available} kg
            </Text>
          ))}
        </>
      )}
      {view !== 'trays' && view !== 'receivables' && (
        <Text style={styles.body}>
          {view === 'ingredients'
            ? 'Current stock and latest 50 receipts'
            : 'Latest 50 records'}
        </Text>
      )}
      {warnings.length > 0 && (
        <Message>
          {view === 'ingredients'
            ? warnings.length + ' ingredients below threshold'
            : warnings.length + ' payments due today or overdue'}
        </Message>
      )}
      {!records.length && <Message>No records found.</Message>}
      {records.slice(0, page * 20).map((row) => (
        <View key={row.id} style={[styles.card, row.alert && styles.alert]}>
          <Text style={styles.heading}>
            {row.alert && view === 'ingredients' ? 'Low stock · ' : ''}
            {row.title}
          </Text>
          <Text style={styles.body}>{row.detail}</Text>
          <Text selectable style={styles.ref}>
            Ref {row.id}
          </Text>
        </View>
      ))}
      {page * 20 < records.length && (
        <AppButton label="Show more" onPress={() => setPage((n) => n + 1)} />
      )}
    </>
  );
}

function OperationForm({
  view,
  data,
  suppliers,
  saved,
  owner,
  apiClient,
  onClose,
  reload,
  ...access
}: Props & Setup & { view: Entry; reload: () => void }) {
  const [d, setDraft] = useState<Draft>(() => saved?.draft ?? emptyEntry());
  const [status, setStatus] = useState<string>(saved?.status ?? '');
  const version = useRef(0);
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const sale = view === 'eggSale' || view === 'feedSale';
  const customer = data.customers.find((c) => c.id === d.customer);
  const item = data.items.find((i) => i.id === d.item);
  const supplier = suppliers.find((s) => s.id === d.supplier);
  const price =
    d.priceSource === 'rate'
      ? { materialRate: d.amount }
      : { purchaseCost: d.amount };
  const broker = data.brokers?.find((b) => b.id === d.broker);
  const material = materialPreview(d.quantity, price);
  const preview = salePreview(view, d);
  const dispatch = eggDispatch(d, preview.count ?? 0);
  const suggestion = data.prices.find(
    (p) => p.customer === customer?.name && p.item === item?.name,
  );
  const pick = needsSupplier(view);
  const missing =
    pick && !suppliers.length
      ? 'No suppliers available.'
      : (sale || view === 'tray') && !data.customers.length
        ? 'No customers available.'
        : itemLabels[view] && !data.items.length
          ? view === 'payment'
            ? 'No unpaid sales.'
            : 'No options available. Check setup.'
          : '';
  function edit(field: keyof Draft, value: string) {
    saveDraft(editEntry(d, field, value));
  }
  function saveDraft(next: Draft) {
    setDraft(next);
    const current = ++version.current;
    setStatus('Saving');
    void operations.edit(owner, view, next).then(
      () => {
        if (current === version.current) setStatus('Draft');
      },
      () => {
        if (current === version.current) setStatus('Unsaved');
      },
    );
  }
  function discard() {
    Alert.alert(
      'Discard saved draft?',
      'This removes the unfinished entry on this device.',
      [
        { text: 'Keep working', style: 'cancel' },
        {
          text: 'Discard draft',
          style: 'destructive',
          onPress: () => {
            setStatus('Saving');
            void operations
              .edit(owner, view, null)
              .then(onClose, () => setStatus('Unsaved'));
          },
        },
      ],
    );
  }
  function describe(r: OperationRequest) {
    const context = [
      entries[view],
      customer?.name,
      item?.name,
      supplier?.name,
      d.date,
    ].filter(Boolean);
    switch (r.action) {
      case 'sale':
        context.push(
          ('formulaId' in r
            ? r.quantityKg + ' kg'
            : r.eggCount +
              ' eggs · Plastic ' +
              r.plasticTrayCount +
              ' · Paper ' +
              r.paperTrayCount) +
            ('rates' in r
              ? ' · ' +
                Object.entries(r.rates)
                  .map(([k, v]) => k + ' ₹' + v + '/egg')
                  .join(' · ')
              : ' × ₹' + r.unitPrice),
          'Total ₹' + preview.total + ' · ' + r.terms + ' · Due ' + r.dueOn,
        );
        break;
      case 'expense':
        context.push('₹' + r.amount, r.paymentMethod, r.remarks ?? '');
        break;
      case 'payment':
        context.push('Payment ₹' + r.amount, r.remarks ?? '');
        break;
      case 'plasticTray':
        context.push(r.quantity + ' · ' + r.kind);
        break;
      case 'purchase':
        context.push(
          'ingredientId' in r
            ? r.quantityKg + ' kg'
            : r.eggCount + ' eggs · ' + r.sourceName,
          'ingredientId' in r
            ? [broker?.name, materialSummary(r.quantityKg, r, r.brokerage)]
                .filter(Boolean)
                .join(' · ')
            : '₹' + r.purchaseCost,
        );
        break;
      case 'paperPurchase':
        context.push(r.quantity + ' trays', '₹' + r.purchaseCost);
        break;
      case 'medicinePurchase':
        context.push(
          r.quantity ? 'Quantity ' + r.quantity : '',
          '₹' + r.purchaseCost,
        );
    }
    return context.filter(Boolean).join('\n');
  }
  return (
    <FarmSubmission<OperationRequest>
      {...access}
      title={entries[view]}
      backLabel="Back to Work"
      onClose={onClose}
      changed={!!status}
      durable
      restored={saved?.status === 'Unconfirmed' ? saved : undefined}
      disabled={!!missing || status === 'Saving' || status === 'Unsaved'}
      prepare={(id) => prepareOperation(view, d, data, suppliers, id)}
      describe={describe}
      post={async (request, signal) => {
        try {
          return await operations.submit(
            owner,
            view,
            {
              status: 'Unconfirmed',
              request,
              draft: d,
              summary: describe(request),
            },
            (r) => {
              if (!active.current || signal.aborted)
                throw Error('Entry closed');
              return postOperation(apiClient, r, signal);
            },
          );
        } catch (error) {
          setStatus('Failed');
          throw error;
        }
      }}
      submitLabel={'Confirm · ' + entries[view]}
    >
      {(locked) => {
        function field(
          key: keyof Draft,
          label: string,
          kind: 'number-pad' | 'decimal-pad' | 'default' = 'decimal-pad',
        ) {
          return (
            <FormField
              key={key}
              label={label}
              keyboardType={kind}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!locked}
              value={
                view === 'ingredient' &&
                key === 'amount' &&
                d.priceMode !== d.priceSource
                  ? ((d.priceMode === 'rate'
                      ? material?.rate
                      : material?.material) ?? '')
                  : d[key]
              }
              maxLength={
                key === 'remarks' ? 500 : kind === 'default' ? 120 : 40
              }
              onChangeText={(v) => edit(key, v)}
            />
          );
        }
        function choice(
          key: keyof Draft,
          label: string,
          options: FarmSetupRecord[],
        ) {
          return (
            <ChoiceField
              key={key}
              label={label}
              value={d[key]}
              options={options}
              placeholder={'Choose ' + label.toLowerCase()}
              disabled={locked}
              onChange={(v) => edit(key, v)}
            />
          );
        }
        return (
          <>
            {status && (
              <Message
                tone={
                  status === 'Unsaved' || status === 'Failed' ? 'error' : 'info'
                }
              >
                {status === 'Saving'
                  ? 'Saving draft…'
                  : status === 'Unsaved'
                    ? 'Draft could not be saved. Edit to retry before leaving.'
                    : status + ' · On this device'}
              </Message>
            )}
            {status && (
              <AppButton
                label="Discard draft"
                variant="secondary"
                onPress={discard}
                disabled={locked || status === 'Saving'}
              />
            )}
            <AppButton
              label="Refresh records"
              variant="secondary"
              onPress={reload}
              disabled={locked || status === 'Saving' || status === 'Unsaved'}
            />
            {missing ? (
              <Message>{missing}</Message>
            ) : (
              <>
                {pick && choice('supplier', 'Supplier', suppliers)}
                {(sale || view === 'tray') &&
                  choice('customer', 'Customer', data.customers)}
                {!!itemLabels[view] &&
                  choice('item', itemLabels[view], data.items)}
                {view === 'eggPurchase' &&
                  field('source', 'Supplier or source', 'default')}
                <DateField
                  label={
                    sale
                      ? 'Sale date'
                      : view === 'expense'
                        ? 'Expense date'
                        : view === 'payment'
                          ? 'Payment date'
                          : view === 'tray'
                            ? 'Return date'
                            : 'Purchase date'
                  }
                  value={d.date}
                  disabled={locked}
                  onChange={(v) => edit('date', v)}
                />
                {view === 'tray' &&
                  choice('kind', 'Return condition', [
                    { id: 'good', name: 'Good' },
                    { id: 'damaged', name: 'Damaged' },
                  ])}
                {sale && item && (
                  <Text style={styles.heading}>
                    {item.available}{' '}
                    {view === 'eggSale' ? 'sellable eggs' : 'kg at mill'}
                  </Text>
                )}
                {view === 'eggSale' ? (
                  <>
                    {field('trays', 'Full trays of 30', 'number-pad')}
                    {field('loose', 'Loose eggs (0–29)', 'number-pad')}
                    <Text style={styles.heading}>
                      {preview.count === undefined
                        ? 'Check egg counts'
                        : preview.count + ' eggs'}
                    </Text>
                    {dispatch.full > 0 &&
                      choice('packaging', 'Tray type', [
                        { id: 'plastic', name: 'Plastic' },
                        { id: 'paper', name: 'Paper' },
                        ...(dispatch.full > 1
                          ? [{ id: 'mixed', name: 'Mixed' }]
                          : []),
                      ])}
                    {dispatch.full > 0 &&
                      d.packaging === 'mixed' &&
                      field(
                        'plastic',
                        'Plastic trays (1–' + (dispatch.full - 1) + ')',
                        'number-pad',
                      )}
                    {dispatch.full > 0 && (
                      <Text style={styles.heading}>
                        {dispatch.plastic === undefined
                          ? 'Allocate all full trays'
                          : dispatch.plastic +
                            ' plastic + ' +
                            dispatch.paper +
                            ' paper'}
                      </Text>
                    )}
                    {!!dispatch.plastic &&
                      field('price', 'Plastic · ₹ per egg')}
                    {!!dispatch.paper &&
                      field('paperPrice', 'Paper · ₹ per egg')}
                    {!!dispatch.loose &&
                      field('loosePrice', 'Loose · ₹ per egg')}
                  </>
                ) : (
                  view !== 'expense' &&
                  view !== 'payment' &&
                  field(
                    'quantity',
                    view === 'ingredient' || view === 'feedSale'
                      ? 'Weight (kg)'
                      : view === 'eggPurchase'
                        ? 'Whole eggs'
                        : view === 'paper' || view === 'tray'
                          ? 'Tray count'
                          : 'Quantity (optional)',
                    view === 'eggPurchase' ||
                      view === 'paper' ||
                      view === 'tray'
                      ? 'number-pad'
                      : 'decimal-pad',
                  )
                )}
                {sale ? (
                  <>
                    {suggestion &&
                      (view !== 'eggSale' ||
                        (dispatch.plastic !== undefined &&
                          !!preview.count)) && (
                        <AppButton
                          label={
                            (view === 'eggSale'
                              ? 'Use previous rate for all eggs ₹'
                              : 'Use previous rate ₹') +
                            suggestion.price +
                            ' · ' +
                            suggestion.date
                          }
                          onPress={() =>
                            view === 'eggSale'
                              ? saveDraft({
                                  ...d,
                                  price: dispatch.plastic
                                    ? suggestion.price
                                    : '',
                                  paperPrice: dispatch.paper
                                    ? suggestion.price
                                    : '',
                                  loosePrice: dispatch.loose
                                    ? suggestion.price
                                    : '',
                                })
                              : edit('price', suggestion.price)
                          }
                          disabled={locked}
                          variant="secondary"
                        />
                      )}
                    {view === 'feedSale' && field('price', 'Agreed ₹ per kg')}
                    {preview.total && (
                      <Text style={styles.heading}>
                        Sale total · ₹{preview.total}
                      </Text>
                    )}
                    {choice('term', 'Payment terms', terms)}
                    {d.term === 'credit' &&
                      field('days', 'Credit days', 'number-pad')}
                    {d.term === 'custom' && (
                      <DateField
                        label="Choose due date"
                        value={d.due || d.date}
                        disabled={locked}
                        onChange={(v) => edit('due', v)}
                      />
                    )}
                    {preview.due && (
                      <Text style={styles.heading}>Due · {preview.due}</Text>
                    )}
                  </>
                ) : view === 'ingredient' ? (
                  <>
                    {choice('priceMode', 'Enter price as', [
                      { id: 'total', name: 'Total material cost' },
                      { id: 'rate', name: 'Rate per kg' },
                    ])}
                    {field(
                      'amount',
                      d.priceMode === 'rate'
                        ? 'Rate per kg (₹)'
                        : 'Total material cost (₹)',
                    )}
                    {choice('broker', 'Broker (optional)', [
                      { id: 'direct', name: 'Direct purchase' },
                      ...(data.brokers ?? []),
                    ])}
                    {broker && (
                      <>
                        {choice(
                          'brokerageMethod',
                          'Brokerage method',
                          brokerageMethods,
                        )}
                        {field(
                          'brokerageValue',
                          d.brokerageMethod === 'percent'
                            ? 'Brokerage (%)'
                            : 'Brokerage (₹)',
                        )}
                      </>
                    )}
                    {material && (
                      <Text style={styles.heading}>
                        {materialSummary(
                          d.quantity,
                          price,
                          broker
                            ? {
                                brokerId: d.broker,
                                method: d.brokerageMethod,
                                value: d.brokerageValue,
                              }
                            : undefined,
                        ) || materialSummary(d.quantity, price)}
                      </Text>
                    )}
                  </>
                ) : (
                  view !== 'tray' &&
                  field(
                    'amount',
                    view === 'payment' || view === 'expense'
                      ? 'Amount (₹)'
                      : 'Total cost (₹)',
                  )
                )}
                {view === 'payment' &&
                  field('remarks', 'Remarks (optional)', 'default')}
                {view === 'expense' && (
                  <>
                    {field('method', 'Payment method', 'default')}
                    {field('remarks', 'Remarks (optional)', 'default')}
                  </>
                )}
              </>
            )}
          </>
        );
      }}
    </FarmSubmission>
  );
}
const styles = StyleSheet.create({
  card: { ...panel, gap: 8, padding: 16 },
  heading: { color: colors.ink, fontWeight: '700', fontSize: 18 },
  body: { color: colors.muted, fontSize: 16 },
  alert: { backgroundColor: colors.warningWash },
  ref: { color: colors.muted, fontSize: 13 },
});
