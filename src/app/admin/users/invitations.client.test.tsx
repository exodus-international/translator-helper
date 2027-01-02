import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { InvitationStatus, ProjectRole } from '@/generated/prisma/enums';
import { createTestRouter } from '../../../../tests/next-router';
import UsersClient from './page.client';

/** The Invitations tab: what the list says about each link. */

afterEach(cleanup);

const slovak = { id: '11111111-1111-4111-8111-111111111111', name: 'Slovak', code: 'sk' };

function makeInvitation(id: string, role: ProjectRole, status: InvitationStatus = InvitationStatus.ACTIVE) {
  return {
    id,
    token: `${id}-token-long-enough-to-truncate`,
    maxUses: null,
    usedCount: 0,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    status,
    role,
    createdAt: new Date(),
    createdBy: { id: 'admin', name: 'Admin', email: 'admin@example.org' },
    languages: [{ language: slovak }],
  };
}

async function openInvitations(invitations: ReturnType<typeof makeInvitation>[]) {
  const { TestRouter } = createTestRouter('/admin/users');
  render(
    <NuqsTestingAdapter hasMemory>
      <TestRouter>
        <UsersClient users={[]} invitations={invitations} languages={[slovak]} />
      </TestRouter>
    </NuqsTestingAdapter>,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole('tab', { name: 'Invitations' }));
  return user;
}

test('each active invitation shows the role it grants', async () => {
  await openInvitations([
    makeInvitation('one', ProjectRole.REVIEWER),
    makeInvitation('two', ProjectRole.TRANSLATOR),
  ]);

  assert.equal(screen.getAllByText('Reviewer').length, 1);
  assert.equal(screen.getAllByText('Translator').length, 1);
});

test('an inactive invitation still shows the role it granted', async () => {
  const user = await openInvitations([
    makeInvitation('one', ProjectRole.REVIEWER, InvitationStatus.REVOKED),
    makeInvitation('two', ProjectRole.TRANSLATOR, InvitationStatus.REVOKED),
  ]);
  assert.equal(screen.queryByText('Reviewer'), null);

  await user.click(screen.getByRole('tab', { name: /inactive/i }));
  assert.equal(screen.getAllByText('Reviewer').length, 1);
  assert.equal(screen.getAllByText('Translator').length, 1);
});
