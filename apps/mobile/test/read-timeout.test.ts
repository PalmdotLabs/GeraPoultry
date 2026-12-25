import assert from 'node:assert/strict';
import test from 'node:test';
import { withReadTimeout } from '../src/farm/read-timeout';

const slow: typeof fetch = async (_, options) =>
  new Promise<Response>((_, reject) => {
    const stop = () => reject(new Error('stopped'));
    if (options?.signal?.aborted) stop();
    else options?.signal?.addEventListener('abort', stop);
  });

test('a slow employee read times out without cancelling its screen or sibling requests', async () => {
  const screen = new AbortController();
  const get = withReadTimeout(slow, 5);
  await assert.rejects(
    get('fixture', { method: 'GET', signal: screen.signal }),
    /stopped/,
  );
  assert.equal(screen.signal.aborted, false);
});

test('navigation cancels pending reads, including a request started after the screen closed', async () => {
  const screen = new AbortController();
  const get = withReadTimeout(slow);
  const request = () =>
    get('fixture', { method: 'GET', signal: screen.signal });
  const pending = request();
  screen.abort();
  await assert.rejects(pending, /stopped/);
  await assert.rejects(request(), /stopped/);
});

test('writes retain their own submission timeout and are issued once', async () => {
  const screen = new AbortController();
  let calls = 0;
  const request = withReadTimeout(async (_, options) => {
    calls++;
    assert.equal(options?.signal, screen.signal);
    return new Response('ok');
  });
  assert.equal(
    await (
      await request('fixture', { method: 'POST', signal: screen.signal })
    ).text(),
    'ok',
  );
  assert.equal(calls, 1);
});
