import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DocumentStatus } from '@/generated/prisma/enums';
import { DEPLOY_NOT_ALLOWED, whyCardCannotMove } from './project-board-move';

const { IN_PROGRESS, PENDING_REVIEW, APPROVED, DEPLOYED } = DocumentStatus;

describe('whyCardCannotMove', () => {
  it('allows the next step and the step back', () => {
    assert.equal(whyCardCannotMove({ from: IN_PROGRESS, to: PENDING_REVIEW, canDeploy: false }), null);
    assert.equal(whyCardCannotMove({ from: PENDING_REVIEW, to: IN_PROGRESS, canDeploy: false }), null);
  });

  it('says where a card that skipped a step can go', () => {
    const reason = whyCardCannotMove({ from: IN_PROGRESS, to: APPROVED, canDeploy: true });
    assert.equal(reason, 'A document moves one step at a time. From "In Progress" it can go to "Not Started" or "In Review".');
  });

  it('keeps moves into and out of Deployed for those who may deploy', () => {
    assert.equal(whyCardCannotMove({ from: APPROVED, to: DEPLOYED, canDeploy: false }), DEPLOY_NOT_ALLOWED);
    assert.equal(whyCardCannotMove({ from: DEPLOYED, to: APPROVED, canDeploy: false }), DEPLOY_NOT_ALLOWED);
    assert.equal(whyCardCannotMove({ from: APPROVED, to: DEPLOYED, canDeploy: true }), null);
  });

  it('says a translation nobody started has to be started first', () => {
    assert.match(whyCardCannotMove({ from: null, to: IN_PROGRESS, canDeploy: true }) ?? '', /has not been started/);
  });
});
