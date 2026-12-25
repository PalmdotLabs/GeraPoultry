import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ApiClient } from '@poultry/api-client';
import type { FarmSetupRecord } from '@poultry/validation';
import { ShedSelector } from './ShedSelector';
import { TaskCard } from '../components/TaskCard';
import { AppButton } from '../components/AppButton';
import { Message } from '../components/Message';
import { farmDate } from '../farm/date';
import { colors, panel } from '../theme';

import {
  loadBirdCounts,
  loadDoseReminders,
  scopedRows,
  type DoseReminder,
  loadCollections,
  type BirdCount,
  type Collection,
} from '../farm/overview';

type Load<T> = { data: T } | 'error' | null;
const number = new Intl.NumberFormat('en-IN');

interface Props {
  apiClient: ApiClient;
  canReadCollections: boolean;
  canReadFlocks: boolean;
  canReadSetup: boolean;
  shedId: string;
  onSelectShed: (shedId: string) => void;
  onOpenHistory: () => void;
  onOpenFlocks: () => void;
  onOpenSchedule: (row: DoseReminder) => void;
  onOpenOverview: () => void;
  work: boolean;
  pendingCollection?: React.ReactNode;
  children?: React.ReactNode;
}

export function FarmOverview({
  apiClient,
  canReadCollections,
  canReadFlocks,
  canReadSetup,
  shedId,
  onSelectShed,
  onOpenHistory,
  onOpenFlocks,
  onOpenSchedule,
  onOpenOverview,
  work,
  pendingCollection,
  children,
}: Props) {
  const [date, setDate] = useState(farmDate);
  const [attempt, setAttempt] = useState(0);
  const [eggs, setEggs] = useState<Load<Collection[]>>(null);
  const [birds, setBirds] = useState<Load<BirdCount[]>>(null);
  const [sheds, setSheds] = useState<Load<FarmSetupRecord[]>>(null);
  const [reminders, setReminders] = useState<Load<DoseReminder[]>>(null);
  const [expanded, setExpanded] = useState(false);
  const [detail, setDetail] = useState<'eggs' | 'birds' | null>(null);
  const [collectionId, setCollectionId] = useState<string | null>(null);
  const [grades, setGrades] = useState<FarmSetupRecord[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    function load<T>(request: Promise<T>, set: (result: Load<T>) => void) {
      void request.then(
        (data) => {
          if (!signal.aborted) set({ data });
        },
        () => {
          if (!signal.aborted) set('error');
        },
      );
    }
    if (canReadCollections)
      load(loadCollections(apiClient, date, signal), setEggs);
    if (canReadFlocks) {
      const counts = loadBirdCounts(apiClient, signal);
      load(counts, setBirds);
      load(
        counts.then((rows) => loadDoseReminders(apiClient, rows, signal)),
        setReminders,
      );
    }
    if (canReadSetup) {
      load(apiClient.listFarmSetup('sheds', { signal }), setSheds);
      if (canReadCollections) {
        void apiClient.listFarmSetup('egg-grades', { signal }).then(
          (data) => {
            if (!signal.aborted) setGrades(data);
          },
          () => {
            if (!signal.aborted) setGrades([]);
          },
        );
      }
    }
    return () => controller.abort();
  }, [
    apiClient,
    attempt,
    canReadCollections,
    canReadFlocks,
    canReadSetup,
    date,
  ]);

  function reload() {
    setEggs(null);
    setBirds(null);
    setReminders(null);
    setExpanded(false);
    setSheds(null);
    setDate(farmDate());
    setAttempt((value) => value + 1);
  }

  const shedOptions =
    canReadSetup && sheds && sheds !== 'error' ? sheds.data : [];

  // Never replace selected-shed totals with whole-farm figures during a lookup.
  const scopeId = canReadSetup ? shedId : '';
  const eggRows =
    eggs && eggs !== 'error' ? scopedRows(eggs.data, scopeId) : [];
  const birdRows =
    birds && birds !== 'error' ? scopedRows(birds.data, scopeId) : [];
  const flockIds = new Set(birdRows.map((row) => row.flockId));
  const assigned =
    reminders && reminders !== 'error'
      ? reminders.data.filter((row) => flockIds.has(row.flockId))
      : [];
  const eggCount = number.format(
    eggRows.reduce((sum, row) => sum + row.totalEggCount, 0),
  );
  const birdCount = number.format(
    birdRows.reduce((sum, row) => sum + row.count, 0),
  );
  function shedName(id: string) {
    return (
      shedOptions.find((shed) => shed.id === id)?.name ??
      `Shed ref ${id.slice(0, 8)}`
    );
  }

  return (
    <View style={styles.stack}>
      <View style={styles.banner}>
        <View style={styles.scope}>
          <Text style={styles.date}>Farm day · {date}</Text>
          {(canReadCollections || canReadFlocks || canReadSetup) && (
            <Pressable
              accessibilityRole="button"
              onPress={reload}
              style={styles.recordButton}
            >
              <Text style={styles.refresh}>Refresh</Text>
            </Pressable>
          )}
        </View>
        {work && (canReadCollections || canReadFlocks) && (
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Open Overview"
            onPress={onOpenOverview}
            style={styles.summary}
          >
            <View style={styles.metrics}>
              {canReadCollections && (
                <View style={styles.metric}>
                  <Text style={styles.figure}>
                    {eggs === 'error'
                      ? 'Unavailable'
                      : !eggs
                        ? '…'
                        : eggRows.length
                          ? eggCount
                          : 'No entries'}
                  </Text>
                  <Text style={styles.caption}>Eggs today</Text>
                </View>
              )}
              {canReadFlocks && (
                <View style={styles.metric}>
                  <Text style={styles.figure}>
                    {birds === 'error'
                      ? 'Unavailable'
                      : !birds
                        ? '…'
                        : birdRows.length
                          ? birdCount
                          : 'No placements'}
                  </Text>
                  <Text style={styles.caption}>Live birds</Text>
                </View>
              )}
            </View>
            <Text
              style={styles.refresh}
              allowFontScaling={false}
              accessible={false}
            >
              ›
            </Text>
          </Pressable>
        )}
        {canReadSetup && (
          <ShedSelector
            sheds={shedOptions}
            selected={scopeId}
            onSelect={(id) => {
              onSelectShed(id);
              setCollectionId(null);
              setExpanded(false);
              setDetail(null);
            }}
          />
        )}
      </View>
      {canReadSetup && sheds === 'error' && (
        <Message tone="error">
          Could not load shed names. Refresh to try again.
        </Message>
      )}
      {pendingCollection}
      {canReadFlocks &&
        (reminders === 'error' ? (
          <Message tone="error">
            Could not check assigned vaccinations. Refresh to try again.
          </Message>
        ) : !reminders ? (
          <Text style={styles.body}>Checking assigned vaccinations…</Text>
        ) : assigned.length > 0 ? (
          <View style={styles.stack}>
            <Text accessibilityRole="header" style={styles.heading}>
              Assigned vaccinations · {assigned.length}
            </Text>
            {(expanded ? assigned : assigned.slice(0, 2)).map((row) => (
              <TaskCard
                key={row.flockId + row.scheduleId}
                tone={
                  row.status === 'Overdue'
                    ? 'clay'
                    : row.status === 'Due today'
                      ? 'gold'
                      : 'blue'
                }
                title={row.status + ' · ' + row.batch}
                description={
                  row.vaccine +
                  ' · ' +
                  row.dose +
                  ' · ' +
                  row.dueDate +
                  ' · Whole flock'
                }
                onPress={() => onOpenSchedule(row)}
              />
            ))}
            {assigned.length > 2 && (
              <AppButton
                variant="secondary"
                label={
                  expanded ? 'Show fewer doses' : 'Show all assigned doses'
                }
                onPress={() => setExpanded(!expanded)}
              />
            )}
          </View>
        ) : !work ? (
          <Text style={styles.body}>
            No vaccination reminders for you in this view.
          </Text>
        ) : null)}
      {children}
      {!work && canReadCollections && (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>
            Eggs recorded today
          </Text>
          {eggs === 'error' ? (
            <Message tone="error">Could not load today’s collections.</Message>
          ) : eggs ? (
            <>
              {eggRows.length > 0 && (
                <Text style={styles.total}>{eggCount} eggs</Text>
              )}
              <Text style={styles.body}>
                {eggRows.length
                  ? `${eggRows.length} ${eggRows.length === 1 ? 'collection' : 'collections'}`
                  : 'No collections recorded today.'}
              </Text>
              {eggRows.length > 0 && (
                <AppButton
                  label={
                    detail === 'eggs'
                      ? 'Hide today’s collections'
                      : 'View today’s collections'
                  }
                  variant="secondary"
                  onPress={() => setDetail(detail === 'eggs' ? null : 'eggs')}
                />
              )}
            </>
          ) : (
            <Text accessibilityLiveRegion="polite" style={styles.body}>
              Loading collections…
            </Text>
          )}
          {detail === 'eggs' &&
            eggRows.map((row) => (
              <View key={row.id} style={styles.record}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: row.id === collectionId }}
                  style={styles.recordButton}
                  onPress={() =>
                    setCollectionId(row.id === collectionId ? null : row.id)
                  }
                >
                  <Text style={styles.heading}>
                    {number.format(row.totalEggCount)} eggs
                  </Text>
                  <Text style={styles.body}>
                    {shedName(row.shedId)} · {row.shift}
                  </Text>
                </Pressable>
                {row.id === collectionId && (
                  <>
                    <Text style={styles.body}>
                      {grades.find(({ id }) => id === row.gradeId)?.name ??
                        `Grade ref ${row.gradeId.slice(0, 8)}`}
                    </Text>
                    <Text style={styles.body}>
                      Good {number.format(row.goodEggCount)} · Cracked{' '}
                      {number.format(row.crackedEggCount)} · Dirty{' '}
                      {number.format(row.dirtyEggCount)}
                    </Text>
                    <Text selectable style={styles.body}>
                      Reference {row.id}
                    </Text>
                  </>
                )}
              </View>
            ))}
          <AppButton
            label="Browse all collection history"
            variant="secondary"
            onPress={onOpenHistory}
          />
        </View>
      )}
      {!work && canReadFlocks && (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>
            Live birds now
          </Text>
          {birds === 'error' ? (
            <Message tone="error">Could not load live bird counts.</Message>
          ) : birds ? (
            <>
              {birdRows.length > 0 && (
                <Text style={styles.total}>{birdCount} birds</Text>
              )}
              {!birdRows.length && (
                <Text style={styles.body}>
                  No flock placements in this view.
                </Text>
              )}
              {birdRows.length > 0 && (
                <AppButton
                  label={
                    detail === 'birds'
                      ? 'Hide flock breakdown'
                      : 'View flock and shed breakdown'
                  }
                  variant="secondary"
                  onPress={() => setDetail(detail === 'birds' ? null : 'birds')}
                />
              )}
            </>
          ) : (
            <Text accessibilityLiveRegion="polite" style={styles.body}>
              Loading bird counts…
            </Text>
          )}
          {detail === 'birds' &&
            birdRows.map((row) => (
              <View key={`${row.flockId}-${row.shedId}`} style={styles.record}>
                <Text style={styles.heading}>
                  {row.batch} · {number.format(row.count)} birds
                </Text>
                <Text style={styles.body}>{shedName(row.shedId)}</Text>
              </View>
            ))}
          <AppButton
            label="Open flock records"
            variant="secondary"
            onPress={onOpenFlocks}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  banner: {
    backgroundColor: colors.forest,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    gap: 6,
  },
  date: { color: colors.gold, fontWeight: '600', fontSize: 15 },
  refresh: { color: colors.white, fontWeight: '600', fontSize: 16 },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 8,
    minHeight: 48,
  },
  metrics: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: { flexGrow: 1, flexShrink: 1, gap: 2 },
  figure: { fontWeight: '700', fontSize: 23, color: colors.white },
  caption: { color: colors.forestMuted, fontSize: 15 },
  scope: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  card: { ...panel, gap: 10 },
  heading: { color: colors.ink, fontSize: 17, fontWeight: '700' },
  total: { color: colors.greenDark, fontSize: 30, fontWeight: '700' },
  body: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  record: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingTop: 8,
    gap: 4,
  },
  recordButton: { minHeight: 48, justifyContent: 'center', gap: 4 },
});
