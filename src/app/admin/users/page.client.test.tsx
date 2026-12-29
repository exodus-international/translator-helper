import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { Role } from '@/generated/prisma/enums';
import { createTestRouter } from '../../../../tests/next-router';
import UsersClient from './page.client';

/**
 * Paging through the user list. The table object changes on every render, so
 * an effect that depended on it sent the list back to page 1 after each click.
 */

afterEach(cleanup);

const now = new Date('2026-12-01T10:00:00Z');

function makeUser(index: number, banned = false) {
  const id = `${banned ? 'banned' : 'user'}-${String(index).padStart(2, '0')}`;
  return {
    id,
    email: `${id}@example.org`,
    name: id,
    role: Role.USER,
    banned,
    createdAt: now,
    updatedAt: now,
    languages: [],
  };
}

// Three pages of active users at 25 a page, and two pages of banned ones.
const users = [
  ...Array.from({ length: 60 }, (_, i) => makeUser(i + 1)),
  ...Array.from({ length: 30 }, (_, i) => makeUser(i + 1, true)),
];

function renderUsers(searchParams = '') {
  const { TestRouter } = createTestRouter('/admin/users');
  render(
    <NuqsTestingAdapter searchParams={searchParams} hasMemory>
      <TestRouter>
        <UsersClient users={users} invitations={[]} languages={[]} />
      </TestRouter>
    </NuqsTestingAdapter>,
  );
  return userEvent.setup();
}

const goTo = (name: string) => screen.getByRole('button', { name: `Go to ${name} page` });

/** Waits past the URL throttle, so a page that springs back is caught. */
async function assertPage(label: string, firstUser: string) {
  await screen.findByText(label);
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.ok(screen.getByText(label));
  assert.ok(within(screen.getByRole('table')).getByText(firstUser));
}

test('the arrow buttons move through the pages', async () => {
  const user = renderUsers();
  await assertPage('Page 1 of 3', 'user-01');

  await user.click(goTo('next'));
  await assertPage('Page 2 of 3', 'user-26');

  await user.click(goTo('last'));
  await assertPage('Page 3 of 3', 'user-51');

  await user.click(goTo('previous'));
  await assertPage('Page 2 of 3', 'user-26');

  await user.click(goTo('first'));
  await assertPage('Page 1 of 3', 'user-01');
});

test('a link to a page opens that page', async () => {
  renderUsers('?page=2');
  await assertPage('Page 2 of 3', 'user-26');
});

test('searching goes back to the first page', async () => {
  const user = renderUsers('?page=2');
  await user.type(screen.getByPlaceholderText(/search/i), 'user-');
  await assertPage('Page 1 of 3', 'user-01');
});

test('switching to banned users goes back to the first page', async () => {
  const user = renderUsers('?page=2');
  await user.click(screen.getByRole('tab', { name: /banned/i }));
  await assertPage('Page 1 of 2', 'banned-01');
});
