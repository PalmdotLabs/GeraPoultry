import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Session } from '@poultry/api-client';
import {
  entries,
  reports,
  allowed,
  type Entry,
  type Report,
} from '../farm/operations';
import { FarmDraftGate, draftTasks } from './FarmDraftGate';
import type { OperationView, EditableFarm } from '@poultry/validation';
import { FinanceScreen } from './FinanceScreen';
import { OperationsScreen } from './OperationsScreen';
import { farmJobs, operations } from './operation-store';
import {
  type FarmJob,
  farmKinds,
  farmTitle,
  mayResume,
} from '../farm/farm-recovery';
import { FarmSubmission } from '../components/FarmSubmission';
import { BackSurface } from '../components/BackSurface';
import { homeBackTarget } from '../farm/navigation';
import { useAuth } from '../auth/AuthProvider';
import type { DoseReminder } from '../farm/overview';
import { TaskCard } from '../components/TaskCard';
import { AppButton } from '../components/AppButton';
import { Message } from '../components/Message';
import { RoleList } from '../components/RoleList';
import { colors, panel, workTitle } from '../theme';
import { EggCollectionRecords } from './EggCollectionRecords';
import { EggStockScreen } from './EggStockScreen';
import { eggRecovery } from './egg-store';
import { getMobileEnvironment } from '../config/environment';
import { EggCollectionScreen } from './EggCollectionScreen';
import { FeedMovementScreen } from './FeedMovementScreen';
import { FeedProductionScreen } from './FeedProductionScreen';
import { FlockArrivalScreen } from './FlockArrivalScreen';
import { FlockCountsScreen } from './FlockCountsScreen';
import { FarmOverview } from './FarmOverview';
import { VaccinationScreen } from './VaccinationScreen';

import {
  employeeHome,
  tabLabels,
  type Tab,
  type Task,
} from '../farm/employee-home';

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
  const [selectedShedId, setSelectedShedId] = useState('');
  const [schedule, setSchedule] = useState<DoseReminder | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [task, setTask] = useState<Task | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  function switchTab(destination: Tab) {
    scroll.current?.scrollTo({ y: 0, animated: false });
    setTab(destination);
  }
  const {
    apiClient: rawClient,
    refresh,
    signOut,
    connectionFailed,
  } = useAuth();
  const {
    canReadFlocks,
    canReadSetup,
    canReadCollections,
    canReadStock,
    canMoveStock,
    canReadHenDay,
    canChangeStage,
    canLinkChicks,
    canCollect,
    canRecordVaccinations,
    canMoveFeed,
    canRecordFeed,
    canRegisterFlock,
    canSetInitialStage,
    canIncludeChicks,
    canRecordShedVaccination,
    canMoveBirds,
    canRecordLoss,
    canOverview,
    canWork,
    workGroups,
    reportViews,
    destinations,
  } = employeeHome(
    account.permissions,
    account.roles.some((r) => r.code === 'admin'),
  );
  const shedId = canReadSetup ? selectedShedId : '';
  const { supabaseUrl, apiUrl } = getMobileEnvironment();
  const owner = [supabaseUrl, apiUrl, account.user.id]
    .map((value) => encodeURIComponent(value).replaceAll('%', '_'))
    .join('.');
  const [collectionStatus, setCollectionStatus] = useState('');
  const apiClient = useMemo(
    () => (rawClient ? farmJobs.protect(rawClient, owner) : null),
    [rawClient, owner],
  );
  const [pendingJobs, setPendingJobs] = useState<(FarmJob | EditableFarm)[]>(
    [],
  );
  const [unreadable, setUnreadable] = useState(false);
  const [reviewJob, setReviewJob] = useState<FarmJob | null>(null);
  const [drafts, setDrafts] = useState<{ view: Entry; status: string }[]>([]);
  const [notices, setNotices] = useState<
    { view: Report; title: string; description: string }[]
  >([]);
  useEffect(() => {
    if (
      task ||
      schedule ||
      reviewJob ||
      refreshError ||
      refreshing ||
      !apiClient
    )
      return;
    const controller = new AbortController();
    const { signal } = controller;
    void Promise.allSettled(
      farmKinds.map((kind) => farmJobs.load(owner, kind)),
    ).then((rows) => {
      if (signal.aborted) return;
      setPendingJobs(
        rows.flatMap((row) =>
          row.status === 'fulfilled' &&
          row.value &&
          mayResume(row.value, account.permissions)
            ? [row.value]
            : [],
        ),
      );
      setUnreadable(rows.some((row) => row.status === 'rejected'));
    });
    const views = (Object.keys(entries) as Entry[]).filter((v) =>
      allowed(v, account.permissions),
    );
    void Promise.all(
      views.map(async (view) => {
        try {
          const saved = await operations.read(owner, view);
          return saved ? { view, status: saved.status } : null;
        } catch {
          return { view, status: 'Check protected draft' };
        }
      }),
    ).then((rows) => {
      if (!signal.aborted) setDrafts(rows.filter((r) => r !== null));
    });
    const alerts: Report[] = ['receivables', 'ingredients'];
    void Promise.all(
      alerts
        .filter((v) => allowed(v, account.permissions))
        .map(async (view) => {
          try {
            const data = await apiClient.getOperation(view, { signal });
            const warnings = data.records.filter((r) => r.alert);
            return warnings.length
              ? {
                  view,
                  title:
                    view === 'ingredients'
                      ? 'Low stock · ' + warnings.length
                      : 'Payments due · ' + warnings.length,
                  description: warnings[0].title + ' · ' + warnings[0].detail,
                }
              : null;
          } catch {
            return {
              view,
              title: reports[view],
              description: 'Could not check alerts. Open to retry.',
            };
          }
        }),
    ).then((rows) => {
      if (!signal.aborted) setNotices(rows.filter((r) => r !== null));
    });
    return () => controller.abort();
  }, [
    account,
    apiClient,
    owner,
    task,
    schedule,
    reviewJob,
    refreshError,
    refreshing,
  ]);
  useEffect(() => {
    if (!canCollect || task || refreshing || refreshError) return;
    let active = true;
    void eggRecovery.read(owner).then(
      (entry) => {
        if (active)
          setCollectionStatus(
            entry
              ? entry.status +
                  ' · ' +
                  new Date(entry.updated).toLocaleString('en-IN')
              : '',
          );
      },
      () => {
        if (active) setCollectionStatus('Check saved collection');
      },
    );
    return () => {
      active = false;
    };
  }, [owner, canCollect, task, refreshing, refreshError]);
  const activeTab = tab && destinations.includes(tab) ? tab : destinations[0];
  // Do not reopen a revoked screen if a later session check restores access.
  if (schedule && !canReadFlocks) setSchedule(null);
  if (reviewJob && !mayResume(reviewJob, account.permissions))
    setReviewJob(null);
  if (selectedShedId && !canReadSetup) setSelectedShedId('');
  if (
    task &&
    !(task in reports
      ? allowed(task as Report, account.permissions)
      : task === 'eggStock'
        ? canReadStock
        : task === 'eggHistory'
          ? canReadCollections
          : task === 'flockCounts'
            ? canReadFlocks
            : workGroups.some((group) =>
                group.actions.some(
                  (action) => action.task === task && action.enabled,
                ),
              ))
  )
    setTask(null);
  const blocked = refreshing || !!refreshError;
  const verificationText = `Access checked ${new Date(verifiedAt).toLocaleString()}.`;

  const historyOpen = task === 'eggHistory' && canReadCollections;
  const backTarget = homeBackTarget(
    accountOpen,
    historyOpen,
    activeTab === 'overview' && canWork,
  );
  function back() {
    if (backTarget === 'account') setAccountOpen(false);
    else if (backTarget === 'history') setTask(null);
    else if (backTarget === 'work') switchTab('work');
  }

  if (reviewJob && rawClient && mayResume(reviewJob, account.permissions)) {
    const summary = describeJob(reviewJob);
    return (
      <FarmSubmission
        title={farmTitle(reviewJob.kind)}
        backLabel="Back"
        onClose={() => setReviewJob(null)}
        changed={false}
        durable
        refreshing={refreshing}
        refreshError={refreshError}
        onVerify={refresh}
        prepare={() => reviewJob.input}
        describe={() => summary}
        restored={{ request: reviewJob.input, summary }}
        post={async (_, signal) => {
          const session = await rawClient.getSession({ signal });
          if (
            session.user.id !== account.user.id ||
            !mayResume(reviewJob, session.permissions)
          ) {
            void refresh();
            throw Error('Account access changed');
          }
          return farmJobs.retry(rawClient, owner, reviewJob, signal);
        }}
        submitLabel="Retry submission"
      >
        {() => null}
      </FarmSubmission>
    );
  }

  if (
    apiClient &&
    (task === 'brokerLedger' ||
      task === 'customerLedger' ||
      task === 'materialLedger' ||
      task === 'financeChanges') &&
    workGroups.some((g) => g.actions.some((a) => a.enabled && a.task === task))
  ) {
    return (
      <FinanceScreen
        key={task + owner + account.permissions.join('.')}
        task={task}
        api={apiClient}
        owner={owner}
        permissions={account.permissions}
        onClose={() => setTask(null)}
        refreshError={refreshError}
        onVerify={refresh}
      />
    );
  }
  if (
    apiClient &&
    task &&
    (task in entries || task in reports) &&
    allowed(task as OperationView, account.permissions)
  ) {
    return (
      <OperationsScreen
        key={task + account.permissions.join('.')}
        view={task as OperationView}
        apiClient={apiClient}
        owner={owner}
        onClose={() => setTask(null)}
        refreshing={refreshing}
        refreshError={refreshError}
        onVerify={refresh}
      />
    );
  }
  if (
    apiClient &&
    ((task === 'eggStock' && canReadStock) ||
      (task === 'eggStorage' && canMoveStock))
  ) {
    return (
      <EggStockScreen
        apiClient={apiClient}
        canRead={canReadStock}
        canMove={canMoveStock}
        returnTo={tabLabels[activeTab]}
        refreshing={refreshing}
        refreshError={refreshError}
        onVerify={refresh}
        onClose={() => setTask(null)}
      />
    );
  }
  if (task === 'eggCollection' && canCollect && apiClient) {
    return (
      <EggCollectionScreen
        returnTo={tabLabels[activeTab]}
        initialShedId={shedId}
        owner={owner}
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
      <FarmDraftGate
        owner={owner}
        kind="arrival"
        permissions={account.permissions}
        onClose={() => setTask(null)}
      >
        {(saved, exit) => (
          <FlockArrivalScreen
            initialDraft={saved?.kind === 'arrival' ? saved.draft : undefined}
            onDraftExit={exit}
            initialShedId={shedId}
            canSetInitialStage={canSetInitialStage}
            canIncludeChicks={canIncludeChicks}
            apiClient={apiClient}
            refreshing={refreshing}
            refreshError={refreshError}
            onClose={() => setTask(null)}
            onVerify={refresh}
            onViewFlocks={
              canReadFlocks ? () => setTask('flockCounts') : undefined
            }
          />
        )}
      </FarmDraftGate>
    );
  }

  if (task === 'feedProduction' && canRecordFeed && apiClient) {
    return (
      <FarmDraftGate
        owner={owner}
        kind="batch"
        permissions={account.permissions}
        onClose={() => setTask(null)}
      >
        {(saved, exit) => (
          <FeedProductionScreen
            initialDraft={saved?.kind === 'batch' ? saved.draft : undefined}
            onDraftExit={exit}
            apiClient={apiClient}
            canReadIngredients={account.permissions.includes('purchases.read')}
            canEstimate={
              account.permissions.includes('admin.access') &&
              account.permissions.includes('feed.production.read')
            }
            onClose={() => setTask(null)}
            onVerify={refresh}
            refreshError={refreshError}
            refreshing={refreshing}
          />
        )}
      </FarmDraftGate>
    );
  }

  if (
    (task === 'feedTransfer' || task === 'feedReturn') &&
    canMoveFeed &&
    apiClient
  ) {
    return (
      <FarmDraftGate
        owner={owner}
        kind={task === 'feedReturn' ? 'returnFeed' : 'movement'}
        permissions={account.permissions}
        onClose={() => setTask(null)}
      >
        {(saved, exit) => (
          <FeedMovementScreen
            initialDraft={
              saved?.kind === 'movement' || saved?.kind === 'returnFeed'
                ? saved.draft
                : undefined
            }
            onDraftExit={exit}
            initialShedId={shedId}
            apiClient={apiClient}
            direction={task === 'feedReturn' ? 'return' : 'transfer'}
            onClose={() => setTask(null)}
            onVerify={refresh}
            refreshing={refreshing}
            refreshError={refreshError}
          />
        )}
      </FarmDraftGate>
    );
  }

  if (schedule && canReadFlocks && apiClient) {
    return (
      <VaccinationScreen
        apiClient={apiClient}
        flock={{ id: schedule.flockId, batchCode: schedule.batch }}
        focusScheduleId={schedule.scheduleId}
        returnTo={tabLabels[activeTab]}
        canRecord={canRecordVaccinations}
        refreshError={refreshError}
        refreshing={refreshing}
        onClose={() => setSchedule(null)}
        onVerify={refresh}
      />
    );
  }

  if (task === 'shedVaccination' && canRecordShedVaccination && apiClient) {
    return (
      <VaccinationScreen
        initialShedId={shedId}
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
        returnTo={tabLabels[activeTab]}
        preferredShedId={shedId}
        apiClient={apiClient}
        canReadSetup={canReadSetup}
        entryKind={
          task === 'birdLoss'
            ? 'mortality'
            : task === 'birdMovement'
              ? 'movement'
              : undefined
        }
        canRecord={canRecordLoss}
        canMove={canMoveBirds}
        canChangeStage={canChangeStage}
        canReadHenDay={canReadHenDay}
        canLinkChicks={canLinkChicks}
        canRecordVaccinations={canRecordVaccinations}
        refreshing={refreshing}
        refreshError={refreshError}
        onClose={() => setTask(null)}
        onVerify={refresh}
      />
    );
  }

  return (
    <BackSurface onBack={backTarget ? back : undefined}>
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
              label="Back to Overview"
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
            ref={scroll}
            key={accountOpen ? 'account' : 'home'}
            contentContainerStyle={styles.content}
          >
            {connectionFailed && (
              <>
                <Message tone="error">
                  The last server request failed. Check the connection and
                  review pending entries before retrying.
                </Message>
                <AppButton
                  label="Check connection"
                  onPress={() => void refresh()}
                  pending={refreshing}
                  variant="secondary"
                />
              </>
            )}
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
                {apiClient && !blocked && (
                  <FarmOverview
                    apiClient={apiClient}
                    canReadCollections={canReadCollections}
                    canReadFlocks={canReadFlocks}
                    canReadSetup={
                      canReadSetup &&
                      (canReadCollections ||
                        canReadFlocks ||
                        canRegisterFlock ||
                        canCollect ||
                        canMoveFeed ||
                        canRecordShedVaccination)
                    }
                    shedId={shedId}
                    onSelectShed={setSelectedShedId}
                    onOpenHistory={() => setTask('eggHistory')}
                    onOpenFlocks={() => setTask('flockCounts')}
                    onOpenSchedule={setSchedule}
                    onOpenOverview={() => switchTab('overview')}
                    work={activeTab === 'work'}
                    pendingCollection={
                      canCollect &&
                      !!collectionStatus && (
                        <TaskCard
                          title="Review saved egg collection"
                          description={collectionStatus}
                          tone="gold"
                          onPress={() => setTask('eggCollection')}
                        />
                      )
                    }
                  >
                    {unreadable && (
                      <Message tone="error">
                        Could not read a protected entry. Check with your
                        administrator before re-entering it.
                      </Message>
                    )}
                    {pendingJobs
                      .filter((job) => mayResume(job, account.permissions))
                      .map((job) => (
                        <TaskCard
                          key={job.kind}
                          title={'Review · ' + farmTitle(job.kind)}
                          description={'draft' in job ? 'Draft' : 'Unconfirmed'}
                          tone="gold"
                          onPress={() =>
                            'draft' in job
                              ? setTask(draftTasks[job.kind])
                              : setReviewJob(job)
                          }
                        />
                      ))}
                    {activeTab === 'work' &&
                      drafts
                        .filter((d) => allowed(d.view, account.permissions))
                        .map((d) => (
                          <TaskCard
                            key={d.view}
                            title={'Review · ' + entries[d.view]}
                            description={d.status}
                            tone="gold"
                            onPress={() => setTask(d.view)}
                          />
                        ))}
                    {notices
                      .filter((n) => allowed(n.view, account.permissions))
                      .map((n) => (
                        <TaskCard
                          key={'alert' + n.view}
                          title={n.title}
                          description={n.description}
                          tone="clay"
                          onPress={() => setTask(n.view)}
                        />
                      ))}
                    {activeTab === 'overview' &&
                      reportViews.map((view) => (
                        <AppButton
                          key={view}
                          label={reports[view]}
                          variant="secondary"
                          onPress={() => setTask(view)}
                        />
                      ))}
                    {activeTab === 'overview' && canReadStock && (
                      <TaskCard
                        title="Egg inventory"
                        description="Farm and cold storage · all sheds"
                        tone="blue"
                        onPress={() => setTask('eggStock')}
                      />
                    )}
                    {activeTab === 'work' ? (
                      canWork ? (
                        workGroups.map(({ label, actions }) => {
                          const available = actions.filter(
                            ({ enabled, task }) =>
                              enabled &&
                              !(task === 'eggCollection' && collectionStatus),
                          );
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
                                {available.map(
                                  ({ title, task: destination }) => (
                                    <Pressable
                                      accessibilityRole="button"
                                      key={destination}
                                      accessibilityLabel={title}
                                      onPress={() => setTask(destination)}
                                      style={({ pressed }) => [
                                        styles.action,
                                        pressed && styles.actionPressed,
                                      ]}
                                    >
                                      <Text style={styles.actionText}>
                                        {title}
                                      </Text>
                                      <Text
                                        accessible={false}
                                        style={styles.chevron}
                                      >
                                        ›
                                      </Text>
                                    </Pressable>
                                  ),
                                )}
                              </View>
                            </View>
                          );
                        })
                      ) : (
                        <Message>
                          No mobile tasks assigned. Ask your administrator for
                          access.
                        </Message>
                      )
                    ) : null}
                  </FarmOverview>
                )}
              </>
            ) : (
              <>
                {refreshError ? (
                  <Message tone="error">{refreshError}</Message>
                ) : null}
                <View style={styles.card}>
                  <View accessible style={styles.detail}>
                    <Text style={styles.detailLabel}>Name</Text>
                    <Text style={styles.detailValue}>
                      {account.user.displayName}
                    </Text>
                  </View>
                  <View accessible style={styles.detail}>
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
                  <Text style={styles.cardTitle}>Your farm tasks</Text>
                  {workGroups.flatMap((group) =>
                    group.actions
                      .filter((action) => action.enabled)
                      .map((action) => (
                        <Text key={action.task} style={styles.body}>
                          {action.title}
                        </Text>
                      )),
                  )}
                  {reportViews.map((view) => (
                    <Text key={view} style={styles.body}>
                      {reports[view]}
                    </Text>
                  ))}
                  {canSetInitialStage && (
                    <Text style={styles.body}>Set the initial flock stage</Text>
                  )}
                  {canReadStock && (
                    <Text style={styles.body}>
                      View egg inventory and movements
                    </Text>
                  )}
                  {canChangeStage && (
                    <Text style={styles.body}>Change flock stage</Text>
                  )}
                  {canLinkChicks && (
                    <Text style={styles.body}>
                      Link a chick purchase to a flock
                    </Text>
                  )}
                  {canReadHenDay && (
                    <Text style={styles.body}>View hen-day production</Text>
                  )}
                  {canIncludeChicks && (
                    <Text style={styles.body}>
                      Include a chick purchase with arrival
                    </Text>
                  )}
                  {canReadFlocks && (
                    <Text style={styles.body}>
                      View flock counts and vaccination schedules
                    </Text>
                  )}
                  {canReadFlocks && canRecordVaccinations && (
                    <Text style={styles.body}>Record scheduled doses</Text>
                  )}
                  {canReadCollections && (
                    <Text style={styles.body}>View egg collections</Text>
                  )}
                  {!canWork && !canOverview && (
                    <Text style={styles.body}>
                      No mobile tasks assigned. Ask your administrator for
                      access.
                    </Text>
                  )}
                </View>
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Session status</Text>
                  <Text style={styles.body}>
                    {refreshError
                      ? 'Check your connection and refresh your account to resume work.'
                      : verificationText}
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
                  onPress={() => switchTab(destination)}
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
    </BackSurface>
  );
}

function describeJob(job: FarmJob) {
  function lines(data: object): string[] {
    return Object.entries(data).flatMap(([key, value]): string[] => {
      if (value == null || value === '' || key === 'submissionId') return [];
      const label =
        key[0].toUpperCase() +
        key.slice(1).replace(/[A-Z]/g, (letter) => ' ' + letter.toLowerCase());
      return typeof value === 'object'
        ? [label, ...lines(value)]
        : [label + ' · ' + String(value)];
    });
  }
  return [
    ...('flockId' in job ? ['Flock · ' + job.flockId] : []),
    ...lines(job.input),
    'Retry only this original entry.',
  ].join('\n');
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
    flexWrap: 'wrap',
    rowGap: 0,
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
    paddingHorizontal: 4,
    marginLeft: 'auto',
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
    flexWrap: 'wrap',
    gap: 6,
    paddingBottom: 8,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  navigationItem: {
    alignItems: 'center',
    borderRadius: 10,
    flexGrow: 1,
    flexShrink: 1,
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
