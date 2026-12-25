import { useEffect, useState } from 'react';
import { Text, View, StyleSheet } from 'react-native';
import type { ApiClient } from '@poultry/api-client';
import type { EggInventory } from '@poultry/validation';
import { AppButton } from '../components/AppButton';
import { TaskScreen } from '../components/TaskScreen';
import { ChoiceField } from '../components/ChoiceField';
import { FormField } from '../components/FormField';
import { DateField } from '../components/DateField';
import { Message } from '../components/Message';
import { FarmSubmission, type AccessProps } from '../components/FarmSubmission';
import { farmDate } from '../farm/date';
import {
  sourceBalance,
  storageLocations,
  storageRequest,
  stockLabel,
  type MovementDraft,
  type StorageRequest,
} from '../farm/egg-stock';
import { colors, panel } from '../theme';

interface Props extends AccessProps {
  apiClient: ApiClient;
  canRead: boolean;
  canMove: boolean;
  onClose: () => void;
  returnTo: string;
}
const directions = {
  store: 'Send to cold storage',
  recover: 'Recover to farm',
};
export function EggStockScreen({
  apiClient,
  canRead,
  canMove,
  returnTo,
  onClose,
  ...access
}: Props) {
  const [data, setData] = useState<EggInventory | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<MovementDraft | null>(null);
  const [edited, setEdited] = useState(false);
  const [location, setLocation] = useState('');
  const [history, setHistory] = useState(false);
  if (draft && !canMove) setDraft(null);
  function refresh() {
    setLoading(true);
    setFailed(false);
    setAttempt((n) => n + 1);
  }
  useEffect(() => {
    if (access.refreshError) return;
    const controller = new AbortController();
    const { signal } = controller;
    void apiClient
      .getEggInventory(canRead ? 'stock' : 'setup', { signal })
      .then(
        (result) => {
          if (signal.aborted) return;
          setData(result);
          setFailed(false);
          setLoading(false);
        },
        () => {
          if (!signal.aborted) {
            setFailed(true);
            setLoading(false);
          }
        },
      );
    return () => controller.abort();
  }, [attempt, canRead, apiClient, access.refreshError]);
  function start(
    direction: MovementDraft['direction'],
    gradeId = '',
    locationId = '',
  ) {
    setEdited(false);
    setDraft({
      direction,
      gradeId,
      locationId,
      quantity: '',
      dirtyOnly: false,
      movedOn: farmDate(),
    });
  }
  const stock = canRead ? data?.stock : null;
  const facility = (id: string) =>
    data?.locations.find((l) => l.id === id)?.name ?? 'Facility unavailable';
  const grade = (id: string) =>
    data?.grades.find((g) => g.id === id)?.name ?? 'Grade unavailable';
  const retry = (
    <>
      <Message tone="error">
        Could not load the latest stock setup. Check your connection and access.
      </Message>
      <AppButton label="Retry" onPress={refresh} disabled={loading} />
    </>
  );
  const title = canRead ? 'Egg inventory' : 'Cold storage';
  if (draft && data && canMove) {
    const { direction, locationId, gradeId, dirtyOnly } = draft;
    const options = storageLocations(data, direction);
    const available =
      stock &&
      options.some((o) => o.id === locationId) &&
      data.grades.some((g) => g.id === gradeId)
        ? sourceBalance(data, draft)
        : null;
    const route =
      direction === 'store'
        ? 'Farm → ' + facility(locationId)
        : facility(locationId) + ' → Farm';
    function edit(fields: Partial<MovementDraft>) {
      setDraft((previous) => previous && { ...previous, ...fields });
      setEdited(true);
    }
    return (
      <FarmSubmission<StorageRequest>
        {...access}
        title={directions[direction]}
        backLabel={'Back to ' + title}
        changed={edited}
        onClose={(saved) => {
          setDraft(null);
          if (saved) {
            setLocation(direction === 'store' ? locationId : '');
            setHistory(false);
            refresh();
          }
        }}
        disabled={loading || failed || !options.length || !data.grades.length}
        submitLabel={directions[direction]}
        prepare={(id) =>
          storageRequest(canRead ? data : { ...data, stock: null }, draft, id)
        }
        post={async (request, signal) => {
          const result = await apiClient.recordEggStock(request, { signal });
          if (!('id' in result)) throw new Error('Missing movement receipt');
          return result;
        }}
        describe={(request) =>
          route +
          ' · ' +
          request.movedOn +
          '\n' +
          grade(request.gradeId) +
          ' · ' +
          request.eggCount.toLocaleString('en-IN') +
          ' eggs · ' +
          (request.dirtyOnly ? 'Dirty only' : 'Counted stock')
        }
      >
        {(locked) => (
          <>
            {loading ? (
              <Message>Refreshing stock…</Message>
            ) : failed ? (
              retry
            ) : (
              <AppButton
                label="Refresh stock"
                variant="secondary"
                disabled={locked}
                onPress={refresh}
              />
            )}
            {!options.length ? (
              <Message>
                No eligible facility. Ask an administrator to check setup.
              </Message>
            ) : (
              <ChoiceField
                label={
                  direction === 'store'
                    ? 'Destination facility'
                    : 'Source facility'
                }
                value={locationId}
                options={options}
                placeholder="Choose facility"
                disabled={locked || loading}
                onChange={(id) => edit({ locationId: id })}
              />
            )}
            <ChoiceField
              label="Egg grade"
              options={data.grades}
              value={gradeId}
              onChange={(id) => edit({ gradeId: id })}
              disabled={locked || loading}
              placeholder="Choose grade"
            />
            <DateField
              label="Movement date"
              value={draft.movedOn}
              onChange={(movedOn) => edit({ movedOn })}
              disabled={locked}
            />
            {(!data.includeDirty || dirtyOnly) && (
              <ChoiceField
                label="Stock category"
                options={[
                  { id: 'counted', name: 'Counted stock' },
                  ...(!data.includeDirty
                    ? [{ id: 'dirty', name: 'Dirty or stained only' }]
                    : []),
                ]}
                value={dirtyOnly ? 'dirty' : 'counted'}
                placeholder="Review category"
                disabled={locked || loading}
                onChange={(value) => edit({ dirtyOnly: value === 'dirty' })}
              />
            )}
            <Text style={styles.body}>
              {data.includeDirty
                ? 'Counted stock includes dirty eggs.'
                : 'Dirty eggs move separately from counted stock.'}{' '}
              The server allocates the oldest eligible receipts first.
            </Text>
            {locationId && options.some((o) => o.id === locationId) && (
              <Text style={styles.heading}>{route}</Text>
            )}
            {!failed && !loading && available !== null && (
              <Text style={styles.heading}>
                Available at source · {stockLabel(available)} eggs
              </Text>
            )}
            <FormField
              label="Number of eggs"
              keyboardType="number-pad"
              defaultValue={draft.quantity}
              autoCorrect={false}
              autoCapitalize="none"
              editable={!locked}
              onChangeText={(quantity) => edit({ quantity })}
            />
          </>
        )}
      </FarmSubmission>
    );
  }
  const choices = [
    { id: 'farm', name: 'Farm' },
    ...(data?.locations ?? []).map((l) => ({
      id: l.id,
      name: l.name + (l.active ? '' : ' · recovery only'),
    })),
  ];
  const rows =
    stock?.balances.filter((row) => row.locationId === (location || null)) ??
    [];
  return (
    <TaskScreen
      title={title}
      onBack={onClose}
      backLabel={'Back to ' + returnTo}
    >
      {access.refreshError ? (
        <>
          <Message tone="error">{access.refreshError}</Message>
          <AppButton
            label="Verify account"
            pending={access.refreshing}
            onPress={() => void access.onVerify()}
          />
        </>
      ) : failed ? (
        retry
      ) : loading || !data ? (
        <Message>Loading egg stock setup…</Message>
      ) : (
        <>
          {stock ? (
            <View style={styles.summary}>
              <Text style={styles.totalLabel}>All sheds · all grades</Text>
              <Text style={styles.total}>
                {stockLabel(stock.totals.sellable)} sellable at farm
              </Text>
              <Text style={styles.totalLabel}>
                Physical eggs · {stockLabel(stock.totals.farm)} at farm ·{' '}
                {stockLabel(stock.totals.cold)} in cold storage
              </Text>
            </View>
          ) : (
            <Text style={styles.body}>Farm-wide · all sheds</Text>
          )}
          <AppButton
            label="Refresh"
            variant="secondary"
            onPress={refresh}
            disabled={access.refreshing}
          />
          {canMove &&
            (!data.grades.length || !data.locations.length ? (
              <Message>
                Ask an administrator to configure grades and facilities.
              </Message>
            ) : (
              <>
                <AppButton
                  label={directions.store}
                  disabled={
                    access.refreshing || !data.locations.some((l) => l.active)
                  }
                  onPress={() => start('store')}
                />
                <AppButton
                  label={directions.recover}
                  variant="secondary"
                  disabled={access.refreshing}
                  onPress={() => start('recover', '', location)}
                />
                {!data.locations.some((l) => l.active) && (
                  <Message>All facilities are recovery only.</Message>
                )}
              </>
            ))}
          {stock ? (
            <>
              <ChoiceField
                label="Stock location"
                options={choices}
                placeholder="Choose location"
                value={location || 'farm'}
                onChange={(v) => setLocation(v === 'farm' ? '' : v)}
              />
              <Text style={styles.body}>
                {data.includeDirty
                  ? 'Dirty eggs count toward stock.'
                  : 'Dirty eggs are outside counted stock.'}{' '}
                Cracked eggs are excluded. Only good and purchased eggs at the
                farm are sellable.
              </Text>
              {!rows.length && (
                <Message>No stock recorded at this location.</Message>
              )}
              {rows.map((row) => (
                <View key={row.gradeId} style={styles.card}>
                  <Text style={styles.heading} accessibilityRole="header">
                    {grade(row.gradeId)} · {stockLabel(row.physical)} eggs
                  </Text>
                  <Text style={styles.emphasis}>
                    {location
                      ? 'Recover before sale'
                      : stockLabel(row.sellable) + ' sellable'}{' '}
                    · {stockLabel(row.counted)} counted
                  </Text>
                  <Text style={styles.body}>
                    Farm good {stockLabel(row.good)} · Purchased{' '}
                    {stockLabel(row.purchased)} · Dirty {stockLabel(row.dirty)}
                  </Text>
                  {canMove &&
                    row.physical !== '0' &&
                    (location !== '' ||
                      data.locations.some((l) => l.active)) && (
                      <AppButton
                        label={
                          (location ? 'Recover ' : 'Send ') + grade(row.gradeId)
                        }
                        variant="secondary"
                        disabled={access.refreshing}
                        onPress={() =>
                          start(
                            location ? 'recover' : 'store',
                            row.gradeId,
                            location,
                          )
                        }
                      />
                    )}
                </View>
              ))}
              <AppButton
                label={
                  history
                    ? 'Hide movements'
                    : 'Recent movements · all facilities'
                }
                expanded={history}
                variant="secondary"
                onPress={() => setHistory(!history)}
              />
              {history &&
                (!stock.recent.length ? (
                  <Message>No movements recorded.</Message>
                ) : (
                  stock.recent.map((row) => (
                    <View style={styles.card} key={row.id}>
                      <Text style={styles.heading}>
                        {row.direction === 'store'
                          ? 'Sent to '
                          : 'Recovered from '}
                        {facility(row.locationId)}
                      </Text>
                      <Text style={styles.body}>
                        {row.movedOn} · {grade(row.gradeId)} · {row.eggs} eggs
                      </Text>
                      <Text style={styles.body}>
                        Farm {row.farm} including {row.dirty} dirty · Purchased{' '}
                        {row.eggs - row.farm}
                      </Text>
                      <Text selectable style={styles.body}>
                        Reference {row.id}
                      </Text>
                    </View>
                  ))
                ))}
            </>
          ) : (
            <Message>
              You can move eggs. Balance and movement history require stock read
              access.
            </Message>
          )}
        </>
      )}
    </TaskScreen>
  );
}
const styles = StyleSheet.create({
  summary: {
    backgroundColor: colors.forest,
    borderRadius: 16,
    padding: 16,
    gap: 8,
  },
  total: { color: colors.white, fontSize: 23, fontWeight: '700' },
  totalLabel: { color: colors.forestMuted, fontSize: 16 },
  card: { ...panel, gap: 10, padding: 16 },
  heading: { fontSize: 18, fontWeight: '700', color: colors.ink },
  emphasis: { fontWeight: '600', color: colors.greenDark, fontSize: 16 },
  body: { fontSize: 16, color: colors.muted },
});
