import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ErrorUser } from './error-user';
import { createRequestErrorReport, type RequestErrorDeps } from './request-error';

const JANA: ErrorUser = { id: 'user-1', name: 'Jana', email: 'jana@example.com' };
const CONTEXT = { routerKind: 'App Router', routePath: '/documents', routeType: 'action' };

async function report(getUser: RequestErrorDeps['getUser'], cookie: string | undefined = 'session=1') {
  const lines: string[] = [];
  const captured: (ErrorUser | null)[] = [];
  const reportRequestError = createRequestErrorReport({
    getUser,
    log: (line) => void lines.push(line),
    capture: (user) => void captured.push(user),
    timeoutMs: 20,
  });
  const error = Object.assign(new Error('Database is down'), { digest: '42' });
  await reportRequestError(error, { path: '/documents', method: 'POST', headers: cookie ? { cookie } : {} }, CONTEXT);
  return { lines, captured };
}

const NAMED = '[Error] POST /documents for "Jana" <jana@example.com>: "Database is down" (digest 42)';
const UNNAMED = '[Error] POST /documents for someone not signed in or not found: "Database is down" (digest 42)';

describe('reportRequestError', () => {
  it('names the person whose request failed, in the log and to Sentry', async () => {
    assert.deepEqual(await report(async () => JANA), { lines: [NAMED], captured: [JANA] });
  });

  it('still reports the error when the lookup fails', async () => {
    const failing = () => Promise.reject(new Error('Database is down'));
    assert.deepEqual(await report(failing), { lines: [UNNAMED], captured: [null] });
  });

  it('still reports the error when the lookup hangs', async () => {
    assert.deepEqual(await report(() => new Promise(() => {})), { lines: [UNNAMED], captured: [null] });
  });

  it('looks nobody up for a request without cookies', async () => {
    let asked = false;
    const lookup = async () => {
      asked = true;
      return JANA;
    };
    assert.deepEqual(await report(lookup, ''), { lines: [UNNAMED], captured: [null] });
    assert.equal(asked, false);
  });
});
