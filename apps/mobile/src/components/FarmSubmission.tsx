import { useRef, useState, type ReactNode } from 'react';
import { Alert, Text } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { isDefiniteRejection, withSubmissionTimeout } from '../farm/submission';
import { TaskScreen } from './TaskScreen';
import { AppButton } from './AppButton';
import { Message } from './Message';
import { colors } from '../theme';
import { CheckpointError } from '../farm/operation-recovery';

export interface AccessProps {
  refreshing: boolean;
  refreshError: string | null;
  onVerify: () => Promise<void>;
}

// Keep an uncertain message locked even if a later retry is rejected.
export function FarmSubmission<T extends { submissionId: string }>({
  title,
  backLabel,
  onClose,
  changed,
  refreshing,
  refreshError,
  onVerify,
  prepare,
  post,
  describe,
  submitLabel,
  restored,
  durable = false,
  children,
  disabled = false,
}: AccessProps & {
  title: string;
  backLabel: string;
  onClose: (saved: boolean) => void;
  changed: boolean;
  prepare: (id: string) => T | string;
  post: (request: T, signal: AbortSignal) => Promise<{ id: string }>;
  describe: (request: T) => string;
  submitLabel: string;
  restored?: { request: T; summary: string };
  durable?: boolean;
  disabled?: boolean;
  children: (locked: boolean) => ReactNode;
}) {
  const posting = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [review, setReview] = useState<{ request: T; summary: string } | null>(
    null,
  );
  const [attempt, setAttempt] = useState<{
    request: T;
    summary: string;
    id?: string;
  } | null>(restored ?? null);
  const saved = !!attempt?.id;
  function back() {
    if (posting.current) return;
    if (review) {
      setReview(null);
      return;
    }
    if (durable) {
      onClose(saved);
      return;
    }
    if (saved || (!changed && !attempt)) {
      onClose(saved);
      return;
    }
    Alert.alert(
      attempt ? 'Leave an unconfirmed submission?' : 'Discard this draft?',
      attempt
        ? 'This may already be saved. Review the protected submission from the home screen before entering it again.'
        : 'Your changes will be lost.',
      [
        { text: 'Keep working', style: 'cancel' },
        {
          text: attempt ? 'Leave' : 'Discard draft',
          style: 'destructive',
          onPress: () => onClose(false),
        },
      ],
    );
  }
  async function submit() {
    if (posting.current || refreshing || refreshError || saved) return;
    const request =
      attempt?.request ?? review?.request ?? prepare(randomUUID());
    if (typeof request === 'string') {
      setError(request);
      return;
    }
    const summary = attempt?.summary ?? review?.summary ?? describe(request);
    if (!attempt && !review) {
      setError('');
      setReview({ request, summary });
      return;
    }
    posting.current = true;
    setPending(true);
    setError('');
    try {
      const { id } = await withSubmissionTimeout((signal) =>
        post(request, signal),
      );
      setAttempt({ request, summary, id });
    } catch (reason) {
      if (reason instanceof CheckpointError) {
        setError(reason.message);
      } else if (!isDefiniteRejection(reason)) {
        setAttempt({ request, summary });
        setError('Save unconfirmed. Retry the same submission when connected.');
      } else if (reason.status === 401 || reason.status === 403) {
        setError('Verify your access before trying again.');
        void onVerify();
      } else {
        setError(
          attempt
            ? 'Still unconfirmed. Check the original submission with your administrator.'
            : reason.status === 409
              ? 'This conflicts with the current records. Refresh and check before trying again.'
              : reason.status === 400
                ? reason.message
                : 'The server rejected this entry. Check the details and try again.',
        );
      }
    } finally {
      setReview(null);
      posting.current = false;
      setPending(false);
    }
  }
  return (
    <TaskScreen
      title={review ? 'Review entry' : title}
      key={saved ? 'saved' : attempt ? 'retry' : review ? 'review' : 'entry'}
      onBack={back}
      backLabel={review ? 'Edit details' : backLabel}
      disabled={pending}
      errors={error && !attempt ? { entry: error } : undefined}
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
      ) : (
        <>
          {review ? (
            <>
              <Text style={{ color: colors.ink, fontSize: 18 }}>
                {review.summary}
              </Text>
              <Message>Check these details before saving.</Message>
            </>
          ) : attempt ? (
            <>
              <Message tone={saved ? 'success' : 'info'}>
                {saved ? 'Saved' : 'Unconfirmed'}
              </Message>
              <Text style={{ color: colors.ink, fontSize: 18 }}>
                {attempt.summary}
              </Text>
              <Text selectable style={{ color: colors.muted }}>
                {saved
                  ? 'Reference ' + attempt.id
                  : 'Submission ' + attempt.request.submissionId}
              </Text>
            </>
          ) : (
            children(pending || refreshing)
          )}
          {attempt && error ? <Message tone="error">{error}</Message> : null}
          {saved ? (
            <AppButton label="Done" onPress={back} />
          ) : (
            <AppButton
              label={
                pending
                  ? 'Saving…'
                  : attempt
                    ? 'Retry submission'
                    : review
                      ? submitLabel
                      : 'Review entry'
              }
              pending={pending}
              disabled={refreshing || (!attempt && disabled)}
              onPress={() => void submit()}
            />
          )}
        </>
      )}
    </TaskScreen>
  );
}
