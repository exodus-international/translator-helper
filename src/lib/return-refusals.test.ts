import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { z } from 'zod';
import { isRefusal, refuse, RefusedError } from './action-refusal';
import { createRefusalLog, type RefusalLogDeps } from './return-refusals';
import { parseInput } from './validation';

const JANA = { id: 'user-1', name: 'Jana', email: 'jana@example.com' };

function refusalLog(getUser: RefusalLogDeps['getUser'] = async () => JANA) {
  const written: Parameters<RefusalLogDeps['write']>[] = [];
  return { written, ...createRefusalLog({ getUser, write: (...entry) => void written.push(entry), timeoutMs: 20 }) };
}

const { returnRefusals } = refusalLog();

describe('returnRefusals', () => {
  it('passes a result through', async () => {
    assert.equal(await returnRefusals('saveAction', async () => 'saved'), 'saved');
  });

  it('returns an expected "no" with its message', async () => {
    const result = await returnRefusals('saveAction', async () => {
      throw new RefusedError('Already exists');
    });
    assert.deepEqual(result, refuse('Already exists'));
  });

  it('returns what was wrong with the input', async () => {
    const result = await returnRefusals('saveAction', async () => parseInput(z.object({ name: z.string().max(3, 'is too long') }), { name: 'Glory' }));
    assert.ok(isRefusal(result));
    assert.equal(result.refused.message, 'name: is too long');
  });

  it('lets every other error through, redirects included', async () => {
    const redirect = Object.assign(new Error('NEXT_REDIRECT'), { digest: 'NEXT_REDIRECT;push;/login;307;' });
    await assert.rejects(
      returnRefusals('saveAction', async () => {
        throw redirect;
      }),
      redirect,
    );
  });
});

describe('the refusal log', () => {
  it('says who was refused, by which action and with what message', async () => {
    const { returnRefusals, written } = refusalLog();
    await returnRefusals('saveAction', async () => {
      throw new RefusedError('Already exists');
    });
    assert.deepEqual(written, [
      [
        '[Refused] saveAction for "Jana" <jana@example.com>: "Already exists"',
        { action: 'saveAction', 'user.id': 'user-1', 'user.email': 'jana@example.com', 'user.name': 'Jana' },
      ],
    ]);
  });

  it('still returns the message when the lookup of the person hangs', async () => {
    const { returnRefusals, written } = refusalLog(() => new Promise(() => {}));
    const result = await returnRefusals('saveAction', async () => refuse('Already exists'));
    assert.deepEqual(result, refuse('Already exists'));
    assert.match(written[0]![0], /for someone not signed in or not found: /);
  });

  it('leaves out what is meant only for the reader', async () => {
    const { returnRefusals, written } = refusalLog();
    const result = await returnRefusals('suggestAction', async () => {
      throw new RefusedError('Ask Petr (petr@example.com)', 'Role needed');
    });
    assert.deepEqual(result, refuse('Ask Petr (petr@example.com)'));
    assert.ok(!JSON.stringify(written).includes('petr@example.com'));
    assert.match(written[0]![0], /"Role needed"$/);
  });

  it('records a refusal the action returned itself', async () => {
    const { returnRefusals, written } = refusalLog();
    await returnRefusals('applyAction', async () => refuse('No longer open'));
    assert.equal(written.length, 1);
  });

  it('writes nothing for a result or an unexpected error', async () => {
    const { returnRefusals, written } = refusalLog();
    await returnRefusals('saveAction', async () => 'saved');
    await assert.rejects(
      returnRefusals('saveAction', async () => {
        throw new Error('Database is down');
      }),
    );
    assert.deepEqual(written, []);
  });

  it('records a refusal to someone not signed in', async () => {
    const { logRefusal, written } = refusalLog(async () => null);
    await logRefusal('registerAction', 'Expired');
    assert.deepEqual(written, [['[Refused] registerAction for someone not signed in or not found: "Expired"', { action: 'registerAction' }]]);
  });

  it('keeps a name with a line break on one line', async () => {
    const { logRefusal, written } = refusalLog(async () => ({ ...JANA, name: 'Jana\n[Error] fake' }));
    await logRefusal('saveAction', 'No');
    assert.ok(!written[0]![0].includes('\n'));
  });

  it('still answers the person when the user cannot be looked up', async (t) => {
    t.mock.method(console, 'error', () => {});
    const { returnRefusals } = refusalLog(async () => {
      throw new Error('Database is down');
    });
    const result = await returnRefusals('saveAction', async () => refuse('No'));
    assert.deepEqual(result, refuse('No'));
  });
});
