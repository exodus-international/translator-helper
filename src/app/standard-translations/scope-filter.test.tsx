import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ScopeSelection } from '@/domain/standard-translation/standard-translation.types';
import { defaultSelection } from '@/domain/standard-translation/standard-translation.types';
import { ScopeFilter } from './scope-filter';

/** The Scope filter as a page opens it: everything ticked, and unticking a project leaves the rest. */

afterEach(cleanup);

const projects = [
  { id: 'project-exodus', name: 'Exodus 90', count: 9 },
  { id: 'project-lent', name: 'Lent 2026', count: 4 },
];

test('everything is ticked by default, and unticking a project leaves the rest', async () => {
  const changes: ScopeSelection[] = [];
  render(
    <ScopeFilter
      selection={defaultSelection(projects)}
      scopes={{ general: 21, projects }}
      onChange={(selection) => changes.push(selection)}
    />,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Scope: All projects + active' }));

  const item = (name: RegExp) => screen.getByRole('menuitemcheckbox', { name });
  for (const name of [/All projects/, /Exodus 90/, /Lent 2026/]) {
    assert.equal(item(name).getAttribute('aria-checked'), 'true');
  }

  await user.click(item(/Lent 2026/));
  assert.deepEqual(changes, [{ includeGeneral: true, projectIds: ['project-exodus'] }]);
});
