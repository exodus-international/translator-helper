import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { refuse, throwIfRefused } from './action-refusal';

describe('throwIfRefused', () => {
  it('hands a result back unchanged', () => {
    const result = { id: 'version-1' };
    assert.equal(throwIfRefused(result), result);
  });

  it('throws a refusal with its message, so a catch that shows errors shows the reason', () => {
    assert.throws(() => throwIfRefused(refuse('Already exists')), { message: 'Already exists' });
  });
});
