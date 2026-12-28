import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { reviewerRoleNeededMessage } from './suggestion.refusal';

const NEED = 'You need the Reviewer role in this language to add suggestions or comments.';

describe('reviewerRoleNeededMessage', () => {
  it('names the manager with an email', () => {
    assert.equal(
      reviewerRoleNeededMessage([{ name: 'Jana', email: 'jana@example.com' }]),
      `${NEED} Ask the language's manager to change your role: Jana (jana@example.com).`,
    );
  });

  it('lists every manager, by email alone when there is no name', () => {
    assert.equal(
      reviewerRoleNeededMessage([
        { name: 'Jana', email: 'jana@example.com' },
        { name: '', email: 'petr@example.com' },
      ]),
      `${NEED} Ask one of the language's managers to change your role: Jana (jana@example.com), petr@example.com.`,
    );
  });

  it('points to an administrator when the language has no manager', () => {
    assert.equal(
      reviewerRoleNeededMessage([]),
      `${NEED} This language has no manager, so ask an administrator to change your role.`,
    );
  });
});
