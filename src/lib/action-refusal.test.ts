import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { z } from 'zod';
import { isRefusal, refuse, RefusedError, returnRefusals } from './action-refusal';
import { parseInput } from './validation';

describe('returnRefusals', () => {
  it('passes a result through', async () => {
    assert.equal(await returnRefusals(async () => 'saved'), 'saved');
  });

  it('returns an expected "no" with its message', async () => {
    const result = await returnRefusals(async () => {
      throw new RefusedError('Already exists');
    });
    assert.deepEqual(result, refuse('Already exists'));
  });

  it('returns what was wrong with the input', async () => {
    const result = await returnRefusals(async () => parseInput(z.object({ name: z.string().max(3, 'is too long') }), { name: 'Glory' }));
    assert.ok(isRefusal(result));
    assert.equal(result.refused.message, 'name: is too long');
  });

  it('lets every other error through, redirects included', async () => {
    const redirect = Object.assign(new Error('NEXT_REDIRECT'), { digest: 'NEXT_REDIRECT;push;/login;307;' });
    await assert.rejects(
      returnRefusals(async () => {
        throw redirect;
      }),
      redirect,
    );
  });
});
