import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { actionErrorMessage } from './action-error';

const FALLBACK = 'Failed to save';

describe('actionErrorMessage', () => {
  it('replaces the text React shows instead of a server error in production', () => {
    const minified =
      'Minified React error #441; visit https://react.dev/errors/441 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.';
    const full =
      'An error occurred in the Server Components render. The specific message is omitted in production builds to avoid leaking sensitive details.';
    assert.equal(actionErrorMessage(new Error(minified), FALLBACK), FALLBACK);
    assert.equal(actionErrorMessage(new Error(full), FALLBACK), FALLBACK);
  });

  it('keeps a message written for the reader', () => {
    assert.equal(actionErrorMessage(new Error('The image is too large'), FALLBACK), 'The image is too large');
  });

  it('uses the fallback when there is no message', () => {
    assert.equal(actionErrorMessage(new Error(''), FALLBACK), FALLBACK);
    assert.equal(actionErrorMessage('text', FALLBACK), FALLBACK);
    assert.equal(actionErrorMessage(undefined, FALLBACK), FALLBACK);
  });
});
