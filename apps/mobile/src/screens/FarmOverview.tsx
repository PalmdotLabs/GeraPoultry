import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ApiClient } from '@poultry/api-client';
import type { FarmSetupRecord } from '@poultry/validation';
import { AppButton } from '../components/AppButton';
import { Message } from '../components/Message';
import { farmDate } from '../farm/date';
import { colors, panel } from '../theme';

import {
  loadBirdCounts,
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
}: Props) {
  const [date, setDate] = useState(farmDate);
  const [attempt, setAttempt] = useState(0);
  const [eggs, setEggs] = useState<Load<Collection[]>>(null);
  const [birds, setBirds] = useState<Load<BirdCount[]>>(null);
  const [sheds, setSheds] = useState<Load<FarmSetupRecord[]>>(null);
  const [choosingShed, setChoosingShed] = useState(false);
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
    if (canReadFlocks) load(loadBirdCounts(apiClient, signal), setBirds);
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
    setSheds(null);
    setDate(farmDate());
    setAttempt((value) => value + 1);
  }

  const shedOptions =
    canReadSetup && sheds && sheds !== 'error' ? sheds.data : [];
  const selectedShed = shedOptions.find(({ id }) => id === shedId);
  const inScope = (row: { shedId: string }) =>
    !selectedShed || row.shedId === selectedShed.id;
  const eggRows = eggs && eggs !== 'error' ? eggs.data.filter(inScope) : [];
  const birdRows = birds && birds !== 'error' ? birds.data.filter(inScope) : [];
  function shedName(id: string) {
    return (
      shedOptions.find((shed) => shed.id === id)?.name ??
      `Shed ref ${id.slice(0, 8)}`
    );
  }

  return (
    <View style={styles.stack}>
      <View style={styles.scope}>
        <Text style={styles.body}>{date} · Farm time</Text>
        <AppButton
          label="Refresh overview"
          variant="secondary"
          onPress={reload}
        />
      </View>
      {canReadSetup && sheds === 'error' && (
        <Message tone="error">
          Could not load sheds. Showing all visible records.
        </Message>
      )}
      {shedOptions.length > 0 && (
        <AppButton
          label={`Shed: ${selectedShed?.name ?? 'All sheds'}`}
          variant="secondary"
          onPress={() => setChoosingShed(!choosingShed)}
        />
      )}
      {choosingShed && shedOptions.length > 0 && (
        <View style={styles.stack}>
          {[{ id: '', name: 'All sheds' }, ...shedOptions].map(
            ({ id, name }) => (
              <AppButton
                key={id}
                label={name}
                variant={id === shedId ? 'primary' : 'secondary'}
                onPress={() => {
                  onSelectShed(id);
                  setChoosingShed(false);
                  setCollectionId(null);
                }}
              />
            ),
          )}
        </View>
      )}
      {canReadCollections && (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>
            Eggs recorded today
          </Text>
          {eggs === 'error' ? (
            <Message tone="error">Could not load today’s collections.</Message>
          ) : eggs ? (
            <>
              <Text style={styles.total}>
                {number.format(
                  eggRows.reduce((total, row) => total + row.totalEggCount, 0),
                )}{' '}
                eggs
              </Text>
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
      {canReadFlocks && (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>
            Live birds now
          </Text>
          {birds === 'error' ? (
            <Message tone="error">Could not load live bird counts.</Message>
          ) : birds ? (
            <>
              <Text style={styles.total}>
                {number.format(
                  birdRows.reduce((total, row) => total + row.count, 0),
                )}{' '}
                birds
              </Text>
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
