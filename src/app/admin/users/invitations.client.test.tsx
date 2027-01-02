import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { cleanup, render, screen, within } from '@testing-library/react';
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

async function openCreateDialog(user: Awaited<ReturnType<typeof openInvitations>>) {
  await user.click(screen.getByRole('button', { name: 'Create Invitation' }));
  return within(await screen.findByRole('dialog'));
}

async function chooseRole(user: Awaited<ReturnType<typeof openInvitations>>, role: string) {
  await user.click(screen.getByRole('combobox', { name: 'Role' }));
  await user.click(await screen.findByRole('option', { name: role }));
}

const isDisabled = (element: HTMLElement) => (element as HTMLButtonElement).disabled;

test('a Reviewer invitation cannot be created until a language is ticked', async () => {
  const user = await openInvitations([]);
  const dialog = await openCreateDialog(user);
  const create = dialog.getByRole('button', { name: 'Create' });
  assert.match(dialog.getByRole('combobox', { name: 'Role' }).textContent ?? '', /Translator/);
  assert.equal(isDisabled(create), false);

  await chooseRole(user, 'Reviewer');
  assert.equal(isDisabled(create), true);
  assert.ok(dialog.getByText(/needs at least one language/));

  await user.click(dialog.getByRole('checkbox', { name: /Slovak/ }));
  assert.equal(isDisabled(create), false);
  assert.equal(dialog.queryByText(/needs at least one language/), null);
});

test('the dialog offers only the roles a link may hand out', async () => {
  const user = await openInvitations([]);
  await openCreateDialog(user);
  await user.click(screen.getByRole('combobox', { name: 'Role' }));
  await screen.findByRole('option', { name: 'Reviewer' });
  assert.ok(screen.getByRole('option', { name: /Translator/ }));
  assert.equal(screen.getAllByRole('option').length, 2);
});

test('the dialog goes back to Translator after it is closed', async () => {
  const user = await openInvitations([]);
  const dialog = await openCreateDialog(user);
  await chooseRole(user, 'Reviewer');
  await user.click(dialog.getByRole('button', { name: 'Cancel' }));

  const reopened = await openCreateDialog(user);
  assert.match(reopened.getByRole('combobox', { name: 'Role' }).textContent ?? '', /Translator/);
});

test('Reviewer warns about the link and limits it to 21 days, and Translator takes both back', async () => {
  const user = await openInvitations([]);
  const dialog = await openCreateDialog(user);
  const days = dialog.getByLabelText('Expires In (days)') as HTMLInputElement;
  assert.equal(days.value, '30');
  assert.equal(days.max, '');
  assert.equal(dialog.queryByRole('note'), null);

  await chooseRole(user, 'Reviewer');
  assert.equal(days.value, '21');
  assert.equal(days.max, '21');
  assert.match(dialog.getByRole('note').textContent ?? '', /until it expires.*at most 21 days/);

  await chooseRole(user, 'Translator');
  assert.equal(days.value, '30');
  assert.equal(days.max, '');
  assert.equal(dialog.queryByRole('note'), null);
});
