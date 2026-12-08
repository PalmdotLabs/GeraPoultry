import { useEffect, useState } from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { Session } from '@poultry/api-client';
import { useAuth } from '../auth/AuthProvider';
import { AppButton } from '../components/AppButton';
import { Message } from '../components/Message';
import { RoleList } from '../components/RoleList';
import { colors, panel, workTitle } from '../theme';
import { EggCollectionRecords } from './EggCollectionRecords';
import { EggCollectionScreen } from './EggCollectionScreen';
import { FeedMovementScreen } from './FeedMovementScreen';
import { FeedProductionScreen } from './FeedProductionScreen';
import { FlockArrivalScreen } from './FlockArrivalScreen';
import { FlockCountsScreen } from './FlockCountsScreen';
import { FarmOverview } from './FarmOverview';
import { VaccinationScreen } from './VaccinationScreen';

const tabLabels = { work: 'Work', overview: 'Overview' };
type Tab = keyof typeof tabLabels;

interface EmployeeShellProps {
  account: Session;
  verifiedAt: number;
  refreshing: boolean;
  refreshError: string | null;
}

export function EmployeeShell({
  account,
  verifiedAt,
  refreshing,
  refreshError,
}: EmployeeShellProps) {
  const [tab, setTab] = useState<Tab | null>(null);
  const [overviewShedId, setOverviewShedId] = useState('');
  const [accountOpen, setAccountOpen] = useState(false);
  const [task, setTask] = useState<
    | 'eggCollection'
    | 'feedProduction'
    | 'feedTransfer'
    | 'feedReturn'
    | 'eggHistory'
    | 'birdLoss'
    | 'birdMovement'
    | 'flockCounts'
    | 'flockArrival'
    | 'shedVaccination'
    | null
  >(null);
  const { apiClient, refresh, signOut } = useAuth();
  const canReadFlocks = account.permissions.includes('flocks.read');
  const canRecordVaccinations = account.permissions.includes(
    'flocks.vaccination.create',
  );
  const canReadSetup = account.permissions.includes('farm.setup.read');
  const canReadCollections = account.permissions.includes(
    'eggs.collection.read',
  );
  const canCollect =
    canReadSetup && account.permissions.includes('eggs.collection.create');
  const canRecordFeed = account.permissions.includes('feed.production.create');
  const canMoveFeed = account.permissions.includes('feed.distribution.create');
  const canRegisterFlock =
    canReadSetup && account.permissions.includes('flocks.create');
  const canRecordShedVaccination =
    canReadFlocks && canReadSetup && canRecordVaccinations;
  const canRecordLoss =
    canReadFlocks && account.permissions.includes('flocks.mortality.create');
  const canMoveBirds =
    canReadFlocks &&
    canReadSetup &&
    account.permissions.includes('flocks.movement.create');
  const workGroups = [
    {
      label: 'Eggs',
      actions: [
        {
          title: 'Record egg collection',
          task: 'eggCollection',
          enabled: canCollect,
        },
      ],
    },
    {
      label: 'Birds & health',
      actions: [
        { title: 'Record bird loss', task: 'birdLoss', enabled: canRecordLoss },
        { title: 'Move birds', task: 'birdMovement', enabled: canMoveBirds },
        {
          title: 'Record shed vaccination',
          task: 'shedVaccination',
          enabled: canRecordShedVaccination,
        },
        {
          title: 'Register flock arrival',
          task: 'flockArrival',
          enabled: canRegisterFlock,
        },
      ],
    },
    {
      label: 'Feed mill',
      actions: [
        {
          title: 'Record feed batch',
          task: 'feedProduction',
          enabled: canRecordFeed,
        },
        {
          title: 'Send feed to shed',
          task: 'feedTransfer',
          enabled: canMoveFeed,
        },
        {
          title: 'Return feed to mill',
          task: 'feedReturn',
          enabled: canMoveFeed,
        },
      ],
    },
  ] as const;
  const canWork = workGroups.some(({ actions }) =>
    actions.some(({ enabled }) => enabled),
  );
  const canOverview = canReadCollections || canReadFlocks;
  const destinations: Tab[] = [];
  if (canWork || !canOverview) destinations.push('work');
  if (canOverview) destinations.push('overview');
  const activeTab = tab && destinations.includes(tab) ? tab : destinations[0];
  const blocked = refreshing || !!refreshError;
  const verificationText = `Live account verification succeeded ${new Date(verifiedAt).toLocaleString()}.`;

  const historyOpen = task === 'eggHistory' && canReadCollections;
  useEffect(() => {
    if (!accountOpen && !historyOpen) return;
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (accountOpen) setAccountOpen(false);
        else setTask(null);
        return true;
      },
    );
    return () => subscription.remove();
  }, [accountOpen, historyOpen]);

  if (task === 'eggCollection' && canCollect && apiClient) {
    return (
      <EggCollectionScreen
        apiClient={apiClient}
        canReadFlocks={canReadFlocks}
        onClose={() => setTask(null)}
        onViewRecords={
          canReadCollections
            ? () => {
                setTab('overview');
                setTask('eggHistory');
              }
            : undefined
        }
        onVerify={refresh}
        refreshError={refreshError}
        refreshing={refreshing}
      />
    );
  }

  if (task === 'flockArrival' && canRegisterFlock && apiClient) {
    return (
      <FlockArrivalScreen
        apiClient={apiClient}
        refreshing={refreshing}
        refreshError={refreshError}
        onClose={() => setTask(null)}
        onVerify={refresh}
        onViewFlocks={canReadFlocks ? () => setTask('flockCounts') : undefined}
      />
    );
  }

  if (task === 'feedProduction' && canRecordFeed && apiClient) {
    return (
      <FeedProductionScreen
        apiClient={apiClient}
        onClose={() => setTask(null)}
        onVerify={refresh}
        refreshError={refreshError}
        refreshing={refreshing}
      />
    );
  }

  if (
    (task === 'feedTransfer' || task === 'feedReturn') &&
    canMoveFeed &&
    apiClient
  ) {
    return (
      <FeedMovementScreen
        apiClient={apiClient}
        direction={task === 'feedReturn' ? 'return' : 'transfer'}
        onClose={() => setTask(null)}
        onVerify={refresh}
        refreshing={refreshing}
        refreshError={refreshError}
      />
    );
  }

  if (task === 'shedVaccination' && canRecordShedVaccination && apiClient) {
    return (
      <VaccinationScreen
        apiClient={apiClient}
        canRecord={canRecordVaccinations}
        refreshError={refreshError}
        refreshing={refreshing}
        onClose={() => setTask(null)}
        onVerify={refresh}
      />
    );
  }

  if (
    (task === 'flockCounts' ||
      (task === 'birdLoss' && canRecordLoss) ||
      (task === 'birdMovement' && canMoveBirds)) &&
    canReadFlocks &&
    apiClient
  ) {
    return (
      <FlockCountsScreen
        apiClient={apiClient}
        canReadSetup={canReadSetup}
        entryKind={
          task === 'birdLoss'
            ? 'mortality'
            : task === 'birdMovement'
              ? 'movement'
              : undefined
        }
        canRecord={account.permissions.includes('flocks.mortality.create')}
        canMove={canMoveBirds}
        canRecordVaccinations={canRecordVaccinations}
        refreshing={refreshing}
        refreshError={refreshError}
        onClose={() => setTask(null)}
        onVerify={refresh}
      />
    );
  }

  return (
    <View style={styles.shell}>
      <View style={styles.topBar}>
        <Text accessibilityRole="header" style={styles.title}>
          {accountOpen ? 'Account' : tabLabels[activeTab]}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setAccountOpen(!accountOpen)}
          style={styles.accountButton}
        >
          <Text style={styles.actionText}>
            {accountOpen ? 'Done' : 'Account'}
          </Text>
        </Pressable>
      </View>
      {historyOpen && !accountOpen ? (
        <>
          <AppButton
            label="Back to overview"
            variant="secondary"
            onPress={() => setTask(null)}
          />
          {blocked ? (
            <View style={styles.content}>
              {refreshError && <Message tone="error">{refreshError}</Message>}
              <AppButton
                label="Verify account"
                onPress={() => void refresh()}
                pending={refreshing}
                variant="secondary"
              />
            </View>
          ) : (
            apiClient && (
              <EggCollectionRecords
                apiClient={apiClient}
                canReadSetup={canReadSetup}
                onVerify={refresh}
              />
            )
          )}
        </>
      ) : (
        <ScrollView
          key={accountOpen ? 'account' : activeTab}
          contentContainerStyle={styles.content}
        >
          {!accountOpen ? (
            <>
              {refreshError && <Message tone="error">{refreshError}</Message>}
              {blocked && (
                <AppButton
                  label="Verify account"
                  onPress={() => void refresh()}
                  pending={refreshing}
                  variant="secondary"
                />
              )}
              {activeTab === 'work' ? (
                canWork ? (
                  workGroups.map(({ label, actions }) => {
                    const available = actions.filter(({ enabled }) => enabled);
                    if (!available.length) return null;
                    return (
                      <View key={label} style={styles.taskGroup}>
                        <Text
                          accessibilityRole="header"
                          style={styles.cardTitle}
                        >
                          {label}
                        </Text>
                        <View style={styles.actionList}>
                          {available.map(({ title, task: destination }) => (
                            <Pressable
                              accessibilityRole="button"
                              disabled={blocked}
                              key={destination}
                              onPress={() => setTask(destination)}
                              style={({ pressed }) => [
                                styles.action,
                                pressed && styles.actionPressed,
                                blocked && styles.actionDisabled,
                              ]}
                            >
                              <Text style={styles.actionText}>{title}</Text>
                              <Text accessible={false} style={styles.chevron}>
                                ›
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      </View>
                    );
                  })
                ) : (
                  <Message>
                    No entry tasks are available for your account.
                  </Message>
                )
              ) : apiClient && !blocked ? (
                <FarmOverview
                  apiClient={apiClient}
                  canReadCollections={canReadCollections}
                  canReadFlocks={canReadFlocks}
                  canReadSetup={canReadSetup}
                  shedId={overviewShedId}
                  onSelectShed={setOverviewShedId}
                  onOpenHistory={() => setTask('eggHistory')}
                  onOpenFlocks={() => setTask('flockCounts')}
                />
              ) : null}
            </>
          ) : (
            <>
              {refreshError ? (
                <Message tone="error">{refreshError}</Message>
              ) : null}
              <View style={styles.card}>
                <View style={styles.detail}>
                  <Text style={styles.detailLabel}>Name</Text>
                  <Text style={styles.detailValue}>
                    {account.user.displayName}
                  </Text>
                </View>
                <View style={styles.detail}>
                  <Text style={styles.detailLabel}>Email address</Text>
                  <Text style={styles.detailValue}>
                    {account.user.email ??
                      'No email address is available on this profile.'}
                  </Text>
                </View>
                <View style={styles.detail}>
                  <Text style={styles.detailLabel}>Roles</Text>
                  <RoleList roles={account.roles} />
                </View>
              </View>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Session status</Text>
                <Text style={styles.body}>
                  {refreshError
                    ? 'Live verification needs attention. The account information shown is the last verified response, not an offline-authenticated session.'
                    : `${verificationText} This active account does not require administrator access.`}
                </Text>
                <AppButton
                  disabled={refreshing}
                  label="Refresh account"
                  onPress={() => void refresh()}
                  pending={refreshing}
                  variant="secondary"
                />
                <AppButton
                  disabled={refreshing}
                  label="Sign out on this device"
                  onPress={() => void signOut()}
                  variant="danger"
                />
                <Text style={styles.note}>
                  Sign-out clears this device only and does not revoke other
                  sessions.
                </Text>
              </View>
            </>
          )}
        </ScrollView>
      )}
      {!accountOpen && !historyOpen && destinations.length > 1 && (
        <View accessibilityRole="tablist" style={styles.navigation}>
          {destinations.map((destination) => {
            const selected = activeTab === destination;
            const label = tabLabels[destination];
            return (
              <Pressable
                accessibilityRole="tab"
                accessibilityLabel={label}
                accessibilityState={{ selected }}
                key={destination}
                onPress={() => setTab(destination)}
                style={[
                  styles.navigationItem,
                  selected && styles.navigationSelected,
                ]}
              >
                <Text
                  style={[
                    styles.navigationLabel,
                    selected && styles.navigationLabelSelected,
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    backgroundColor: colors.canvas,
    flex: 1,
  },
  content: {
    gap: 18,
    padding: 20,
    paddingBottom: 28,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  title: { ...workTitle, flexShrink: 1 },
  accountButton: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  taskGroup: { gap: 8 },
  actionList: { ...panel, padding: 0, overflow: 'hidden' },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 56,
    padding: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  actionPressed: { backgroundColor: colors.greenWash },
  actionDisabled: { opacity: 0.6 },
  actionText: {
    color: colors.greenDark,
    fontSize: 17,
    fontWeight: '600',
    flexShrink: 1,
  },
  chevron: { color: colors.green, fontSize: 24 },
  card: {
    ...panel,
    gap: 14,
    padding: 18,
  },
  cardTitle: {
    color: colors.ink,
    fontSize: 19,
    fontWeight: '700',
    lineHeight: 26,
  },
  body: {
    color: colors.muted,
    fontSize: 15,
    lineHeight: 23,
  },
  detail: {
    gap: 6,
  },
  detailLabel: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '600',
  },
  detailValue: {
    color: colors.ink,
    fontSize: 17,
    lineHeight: 24,
  },
  note: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 20,
  },
  navigation: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    gap: 6,
    paddingBottom: 8,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  navigationItem: {
    alignItems: 'center',
    borderRadius: 10,
    flex: 1,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 6,
    paddingVertical: 8,
  },
  navigationSelected: {
    backgroundColor: colors.greenWash,
  },
  navigationLabel: {
    color: colors.muted,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '600',
  },
  navigationLabelSelected: {
    color: colors.ink,
  },
});
