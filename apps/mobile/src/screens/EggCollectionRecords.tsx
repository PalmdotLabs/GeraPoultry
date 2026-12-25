import { trayEquivalent } from '../farm/egg-history';
import { MetricTile } from '../components/MetricTile';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ApiClientError, type ApiClient } from '@poultry/api-client';
import type { EggCollectionList } from '@poultry/validation';
import { AppButton } from '../components/AppButton';
import { Message } from '../components/Message';
import { colors, panel, screenTitle } from '../theme';

const pageSize = 15;
const formatCount = new Intl.NumberFormat('en-IN');

type RecordsResult =
  | { kind: 'ready'; data: EggCollectionList }
  | { kind: 'error'; reason: 'unauthenticated' | 'forbidden' | 'unavailable' };

interface Props {
  apiClient: ApiClient;
  canReadSetup: boolean;
  onVerify: () => Promise<void>;
}

export function EggCollectionRecords({
  apiClient,
  canReadSetup,
  onVerify,
}: Props) {
  const [detail, setDetail] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<RecordsResult | null>(null);
  const [names, setNames] = useState<{
    sheds: Map<string, string>;
    grades: Map<string, string>;
  }>();

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void apiClient.listEggCollections({ page, perPage: pageSize, signal }).then(
      (data) => {
        if (signal.aborted) return;
        const lastPage = Math.max(1, Math.ceil(data.total / data.perPage));
        if (page > lastPage) {
          setPage(lastPage);
          return;
        }
        setResult({ kind: 'ready', data });
      },
      (error: unknown) => {
        if (signal.aborted) return;
        const status = error instanceof ApiClientError ? error.status : null;
        const reason =
          status === 401
            ? 'unauthenticated'
            : status === 403
              ? 'forbidden'
              : 'unavailable';
        setResult({ kind: 'error', reason });
      },
    );
    return () => controller.abort();
  }, [apiClient, page, attempt]);

  useEffect(() => {
    if (!canReadSetup) return;
    const controller = new AbortController();
    const { signal } = controller;
    void Promise.allSettled([
      apiClient.listFarmSetup('sheds', { signal }),
      apiClient.listFarmSetup('egg-grades', { signal }),
    ]).then(([sheds, grades]) => {
      if (signal.aborted) return;
      setNames({
        sheds: new Map(
          sheds.status === 'fulfilled'
            ? sheds.value.map(({ id, name }) => [id, name])
            : [],
        ),
        grades: new Map(
          grades.status === 'fulfilled'
            ? grades.value.map(({ id, name }) => [id, name])
            : [],
        ),
      });
    });
    return () => controller.abort();
  }, [apiClient, canReadSetup, attempt]);

  function changePage(next: number) {
    setDetail(null);
    setResult(null);
    setPage(next);
  }

  function retry() {
    setDetail(null);
    setResult(null);
    setAttempt((previous) => previous + 1);
  }

  const data = result?.kind === 'ready' ? result.data : null;

  return (
    <ScrollView key={page} contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={styles.title}>
        Egg collections
      </Text>
      {!result && (
        <>
          <ActivityIndicator color={colors.greenDark} />
          <Text accessibilityLiveRegion="polite" style={styles.body}>
            Loading egg collections…
          </Text>
        </>
      )}
      {result?.kind === 'error' && (
        <>
          <Message tone="error">
            {result.reason === 'unauthenticated'
              ? 'Verify your account to view egg collections.'
              : result.reason === 'forbidden'
                ? 'Your account cannot view egg collections.'
                : 'Could not load egg collections. Check your connection and try again.'}
          </Message>
          {result.reason === 'unavailable' ? (
            <AppButton
              label="Retry loading records"
              onPress={retry}
              variant="secondary"
            />
          ) : (
            <AppButton
              label="Verify account"
              onPress={() => void onVerify()}
              variant="secondary"
            />
          )}
        </>
      )}
      {data && (
        <>
          {data.collections.length === 0 && (
            <Message>No egg collections recorded yet.</Message>
          )}
          {data.collections.map((record) => {
            const shed = canReadSetup
              ? names?.sheds.get(record.shedId)
              : undefined;
            const grade = canReadSetup
              ? names?.grades.get(record.gradeId)
              : undefined;
            return (
              <View key={record.id} style={styles.card}>
                <Text accessibilityRole="header" style={styles.label}>
                  {record.totalEggCount === 0
                    ? 'Zero eggs recorded'
                    : formatCount.format(record.totalEggCount) + ' eggs'}
                </Text>
                <Text style={styles.body}>
                  {record.collectionDate} · {record.shift}
                </Text>
                <Text style={styles.body}>
                  {shed ?? `Shed ref ${record.shedId.slice(0, 8)}`} ·{' '}
                  {grade ?? `Grade ref ${record.gradeId.slice(0, 8)}`}
                </Text>
                <View style={styles.metrics}>
                  <MetricTile
                    label="Good"
                    value={formatCount.format(record.goodEggCount)}
                  />
                  <MetricTile
                    label="Cracked"
                    value={formatCount.format(record.crackedEggCount)}
                    tone="clay"
                  />
                  <MetricTile
                    label="Dirty"
                    value={formatCount.format(record.dirtyEggCount)}
                    tone="gold"
                  />
                </View>
                <Text style={styles.body}>
                  {record.flockId
                    ? 'Flock ref ' + record.flockId.slice(0, 8)
                    : 'Shed-only collection'}
                </Text>
                <AppButton
                  label={detail === record.id ? 'Hide details' : 'View details'}
                  accessibilityLabel={
                    (detail === record.id ? 'Hide' : 'View') +
                    ' details for ' +
                    record.shift +
                    ', ' +
                    record.collectionDate +
                    ', ' +
                    (grade ?? record.gradeId.slice(0, 8)) +
                    ', ' +
                    (shed ?? record.shedId.slice(0, 8))
                  }
                  expanded={detail === record.id}
                  variant="secondary"
                  onPress={() =>
                    setDetail(detail === record.id ? null : record.id)
                  }
                />
                {detail === record.id && (
                  <>
                    <Text style={styles.body}>Tray equivalents by quality</Text>
                    <Text style={styles.body}>
                      Good · {trayEquivalent(record.goodEggCount)}
                    </Text>
                    <Text style={styles.body}>
                      Cracked · {trayEquivalent(record.crackedEggCount)}
                    </Text>
                    <Text style={styles.body}>
                      Dirty · {trayEquivalent(record.dirtyEggCount)}
                    </Text>
                    {record.flockId && (
                      <Text selectable style={styles.reference}>
                        Flock {record.flockId}
                      </Text>
                    )}
                    <Text selectable style={styles.reference}>
                      Reference {record.id}
                    </Text>
                  </>
                )}
              </View>
            );
          })}
          {data.total > data.perPage && (
            <Text style={styles.body}>
              Page {data.page} of {Math.ceil(data.total / data.perPage)}
            </Text>
          )}
          <View style={styles.pagination}>
            {data.page > 1 && (
              <AppButton
                label="Previous page"
                onPress={() => changePage(data.page - 1)}
                variant="secondary"
              />
            )}
            {data.page * data.perPage < data.total && (
              <AppButton
                label="Next page"
                onPress={() => changePage(data.page + 1)}
                variant="secondary"
              />
            )}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, padding: 20, paddingBottom: 28 },
  title: screenTitle,
  label: { color: colors.ink, fontSize: 20, fontWeight: '700' },
  body: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  reference: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  metrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginVertical: 6,
  },
  card: {
    ...panel,
    gap: 5,
  },
  pagination: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
