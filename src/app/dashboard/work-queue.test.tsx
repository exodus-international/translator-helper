import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import DashboardError from './error';
import DashboardLoading from './loading';
import { buildTeamWork } from './work';
import { WorkQueue } from './work-queue';

afterEach(cleanup);

const now = Date.parse('2026-03-01T10:00:00Z');
const items = buildTeamWork([
  {
    id: 'p',
    name: 'Readings',
    slug: 'readings',
    translationProjects: [{ language: { id: 'cs', code: 'cs', name: 'Czech' } }],
    documents: Array.from({ length: 7 }, (_, index) => ({
      id: String(index),
      title: `Day ${index + 1}`,
      slug: `day-${index + 1}`,
      deadline: index === 0 ? new Date('2026-02-28') : null,
      type: 'DAY',
      versions: [],
    })),
  },
]);

test('pagination focuses the new first document and filtering resets to the first page', async () => {
  render(<WorkQueue scope="team" items={items} userId="me" now={now} />);
  fireEvent.click(screen.getByRole('tab', { name: /Unassigned/ }));
  assert.equal(screen.getAllByRole('link').length, 6);
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
  const last = screen.getByRole('link', { name: /Day 7/ });
  assert.equal(last.getAttribute('href'), '/documents/readings/day-7/cs');
  await waitFor(() => assert.ok(document.activeElement === last));

  fireEvent.click(screen.getByRole('button', { name: /Overdue/ }));
  assert.match(screen.getByRole('link').textContent ?? '', /Day 1/);
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'absent' } });
  assert.ok(screen.getByText('No overdue work'));
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
  assert.ok(screen.getByText('1–6 of 7'));
  assert.equal(screen.getByRole('button', { name: /Overdue/ }).getAttribute('aria-pressed'), 'false');
});

test('only editable language rows offer assignment controls, separate from the editor link', () => {
  const czech = { languageId: 'cs', translators: [], reviewers: null };
  const assignments = { teams: new Map([['cs', czech]]), onSaved: () => {}, reload: () => {} };
  const german = { ...items[1], language: { id: 'de', code: 'de', name: 'German' } };
  render(<WorkQueue scope="team" items={[items[0], german]} userId="me" now={now} assignments={assignments} />);
  const button = screen.getByRole('button', { name: /Assign Day 1 in Czech/ });
  assert.equal(button.closest('a'), null);
  assert.equal(screen.queryByRole('button', { name: /Assign Day 2/ }), null);
  assert.equal(screen.getAllByRole('link').length, 2);
});

test('empty assignment and team views distinguish personal work from shared work', () => {
  const { rerender } = render(<WorkQueue scope="mine" items={[]} userId="me" now={now} />);
  assert.ok(screen.getByText('No active assignments'));
  assert.ok(screen.getByText(/Open Team/));
  rerender(<WorkQueue scope="team" items={[]} userId="me" now={now} />);
  assert.ok(screen.getByText('No open translations or reviews'));
  assert.equal(screen.queryByRole('searchbox'), null);
});

test('dashboard loading is announced and the error action retries the route', () => {
  let retries = 0;
  const { rerender } = render(<DashboardLoading />);
  assert.match(screen.getByRole('status').textContent ?? '', /Loading work/);
  rerender(<DashboardError retry={() => retries++} />);
  assert.ok(screen.getByRole('alert'));
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  assert.equal(retries, 1);
});
