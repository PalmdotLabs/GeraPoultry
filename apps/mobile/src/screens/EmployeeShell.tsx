import { TaskCard } from '../components/TaskCard';
import { FarmBanner } from '../components/FarmBanner';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Session } from '@poultry/api-client';
import { useAuth } from '../auth/AuthProvider';
import { AppButton } from '../components/AppButton';
import { Message } from '../components/Message';
import { RoleList } from '../components/RoleList';
import { colors, panel, screenTitle } from '../theme';
import { EggCollectionRecords } from './EggCollectionRecords';
import { EggCollectionScreen } from './EggCollectionScreen';
import { FeedMovementScreen } from './FeedMovementScreen';
import { FeedProductionScreen } from './FeedProductionScreen';
import { FlockArrivalScreen } from './FlockArrivalScreen';
import { FlockCountsScreen } from './FlockCountsScreen';
import { VaccinationScreen } from './VaccinationScreen';

const farmDay = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'full',
  timeZone: 'Asia/Kolkata',
});

const tabLabels = { today: 'Today', records: 'Records', account: 'Account' };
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
  const [tab, setTab] = useState<Tab>('today');
  const [task, setTask] = useState<
    | 'eggCollection'
    | 'feedProduction'
    | 'feedTransfer'
    | 'feedReturn'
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
  const activeTab = tab === 'records' && !canReadCollections ? 'today' : tab;
  const destinations: Tab[] = canReadCollections
    ? ['today', 'records', 'account']
    : ['today', 'account'];
  const verificationText = `Live account verification succeeded ${new Date(verifiedAt).toLocaleString()}.`;

  if (task === 'eggCollection' && canCollect && apiClient) {
    return (
      <EggCollectionScreen
        apiClient={apiClient}
        canReadFlocks={canReadFlocks}
        onClose={() => setTask(null)}
        onViewRecords={
          canReadCollections
            ? () => {
                setTask(null);
                setTab('records');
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

  if (task === 'flockCounts' && canReadFlocks && apiClient) {
    return (
      <FlockCountsScreen
        apiClient={apiClient}
        canReadSetup={canReadSetup}
        canRecord={account.permissions.includes('flocks.mortality.create')}
        canMove={account.permissions.includes('flocks.movement.create')}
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
      {activeTab === 'records' && canReadCollections && apiClient ? (
        refreshError || refreshing ? (
          <ScrollView contentContainerStyle={styles.content}>
            <Text accessibilityRole="header" style={styles.title}>
              Egg collections
            </Text>
            {refreshError && <Message tone="error">{refreshError}</Message>}
            <AppButton
              label="Verify account"
              onPress={() => void refresh()}
              pending={refreshing}
            />
          </ScrollView>
        ) : (
          <EggCollectionRecords
            apiClient={apiClient}
            canReadSetup={canReadSetup}
            onVerify={refresh}
          />
        )
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {activeTab === 'today' ? (
            <>
              <FarmBanner
                title="Today"
                context={farmDay.format(new Date())}
                description={`Welcome, ${account.user.displayName}.`}
              />
              {refreshError && <Message tone="error">{refreshError}</Message>}
              {canCollect ||
              canRecordFeed ||
              canMoveFeed ||
              canReadFlocks ||
              canRegisterFlock ||
              canRecordShedVaccination ? (
                <View style={styles.taskList}>
                  <Text accessibilityRole="header" style={styles.cardTitle}>
                    Farm tasks
                  </Text>
                  {canCollect && (
                    <TaskCard
                      disabled={refreshing || !!refreshError}
                      title="Record egg collection"
                      description="Count eggs by shed, shift and grade."
                      tone="gold"
                      onPress={() => setTask('eggCollection')}
                    />
                  )}
                  {canRecordFeed && (
                    <TaskCard
                      disabled={refreshing || !!refreshError}
                      title="Record feed production"
                      description="Post a batch using a saved formula version."
                      tone="gold"
                      onPress={() => setTask('feedProduction')}
                    />
                  )}
                  {canMoveFeed && (
                    <>
                      <TaskCard
                        disabled={refreshing || !!refreshError}
                        title="Transfer feed to shed"
                        description="Send finished feed from the mill."
                        tone="gold"
                        onPress={() => setTask('feedTransfer')}
                      />
                      <TaskCard
                        disabled={refreshing || !!refreshError}
                        title="Return unused feed to mill"
                        description="Record unused feed sent back from a shed."
                        tone="gold"
                        onPress={() => setTask('feedReturn')}
                      />
                    </>
                  )}
                  {canReadFlocks && (
                    <TaskCard
                      disabled={refreshing || !!refreshError}
                      title="View flock counts"
                      description="Review live birds and shed placements."
                      tone="green"
                      onPress={() => setTask('flockCounts')}
                    />
                  )}
                  {canRegisterFlock && (
                    <TaskCard
                      disabled={refreshing || !!refreshError}
                      title="Register flock arrival"
                      description="Add an arrival and assign birds to sheds."
                      tone="clay"
                      onPress={() => setTask('flockArrival')}
                    />
                  )}
                  {canRecordShedVaccination && (
                    <TaskCard
                      disabled={refreshing || !!refreshError}
                      title="Record shed vaccination"
                      description="Log a vaccine given to birds in a shed."
                      tone="blue"
                      onPress={() => setTask('shedVaccination')}
                    />
                  )}
                </View>
              ) : (
                <Message>
                  No daily tasks are available for your account.
                </Message>
              )}
              {refreshError ? (
                <AppButton
                  label="Retry account verification"
                  onPress={() => void refresh()}
                  pending={refreshing}
                  variant="secondary"
                />
              ) : null}
            </>
          ) : (
            <>
              <View style={styles.header}>
                <Text accessibilityRole="header" style={styles.title}>
                  Account
                </Text>
                <Text style={styles.greeting}>
                  Manage your profile and session on this device.
                </Text>
              </View>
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
  header: {
    gap: 6,
    paddingTop: 10,
  },
  title: screenTitle,
  taskList: { gap: 10 },
  greeting: {
    color: colors.muted,
    fontSize: 16,
    lineHeight: 24,
  },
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
    backgroundColor: colors.forest,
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
    backgroundColor: colors.gold,
  },
  navigationLabel: {
    color: colors.forestMuted,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '600',
  },
  navigationLabelSelected: {
    color: colors.ink,
  },
});
