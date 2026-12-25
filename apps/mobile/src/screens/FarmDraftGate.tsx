import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert } from 'react-native';
import type { EditableFarm } from '@poultry/validation';
import { farmJobs } from './operation-store';
import { farmTitle, mayResume } from '../farm/farm-recovery';
import { TaskScreen } from '../components/TaskScreen';
import { Message } from '../components/Message';
import { AppButton } from '../components/AppButton';

export const draftTasks = {
  batch: 'feedProduction',
  movement: 'feedTransfer',
  returnFeed: 'feedReturn',
  arrival: 'flockArrival',
} as const;
export type DraftExit = (draft: EditableFarm['draft']) => void;

export function FarmDraftGate({
  owner,
  kind,
  permissions,
  onClose,
  children,
}: {
  owner: string;
  kind: EditableFarm['kind'];
  permissions: string[];
  onClose: () => void;
  children: (saved: EditableFarm | null, exit: DraftExit) => ReactNode;
}) {
  const [saved, setSaved] = useState<EditableFarm | null>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const exit = useDraftExit(owner, kind, onClose);
  useEffect(() => {
    let active = true;
    void farmJobs.load(owner, kind).then(
      (record) => {
        if (!active) return;
        if (record && 'input' in record)
          setError(
            'An unconfirmed submission is waiting. Return to the home screen to review it.',
          );
        else setSaved(record);
      },
      () => {
        if (active)
          setError(
            'Could not read this protected entry. Check with your administrator before re-entering it.',
          );
      },
    );
    return () => {
      active = false;
    };
  }, [owner, kind, attempt]);
  if (saved === undefined || (saved && !mayResume(saved, permissions))) {
    const denied = saved && !mayResume(saved, permissions);
    return (
      <TaskScreen
        title={farmTitle(kind)}
        onBack={onClose}
        backLabel="Back to Work"
      >
        {denied ? (
          <Message tone="error">
            Access to part of this draft has changed. Check with your
            administrator.
          </Message>
        ) : error ? (
          <>
            <Message tone="error">{error}</Message>
            <AppButton
              label="Retry"
              onPress={() => {
                setError('');
                setAttempt((n) => n + 1);
              }}
            />
          </>
        ) : (
          <Message>Checking saved work…</Message>
        )}
      </TaskScreen>
    );
  }
  return children(saved, exit);
}

function useDraftExit(
  owner: string,
  kind: EditableFarm['kind'],
  onClose: () => void,
): DraftExit {
  const busy = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function finish(draft: EditableFarm['draft'] | null) {
    if (busy.current || !mounted.current) return;
    busy.current = true;
    try {
      await farmJobs.edit(owner, kind, draft);
      if (mounted.current) onClose();
    } catch {
      if (mounted.current)
        Alert.alert(
          'Could not update draft',
          'Your form is still open. Check device storage and try again.',
        );
    } finally {
      busy.current = false;
    }
  }
  function exit(draft: EditableFarm['draft']) {
    Alert.alert(
      'Keep this draft?',
      'Save on this device to continue later, or discard the draft and its saved copy.',
      [
        { text: 'Keep working', style: 'cancel' },
        {
          text: 'Discard draft',
          style: 'destructive',
          onPress: () => void finish(null),
        },
        { text: 'Save draft and close', onPress: () => void finish(draft) },
      ],
    );
  }
  return exit;
}
