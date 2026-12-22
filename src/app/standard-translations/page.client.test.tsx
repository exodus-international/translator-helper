import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type {
  StandardTranslationRow,
  StandardTranslationsPage,
} from '@/domain/standard-translation/standard-translation.repository';
import { createTestRouter } from '../../../tests/next-router';
import StandardTranslationsClient from './page.client';

/** The page around the table: its actions and the empty states. */

afterEach(cleanup);

const exodus = { id: '6f1c2d3e-0000-4000-8000-0000000000e9', name: 'Exodus 90' };
const lent = { id: '6f1c2d3e-0000-4000-8000-0000000000f1', name: 'Lent 2026' };
const someone = { id: 'user-ana', name: 'Ana Kovač' };

const gloryBe: StandardTranslationRow = {
  id: 'entry-glory-be',
  languageId: 'lang-hr',
  name: 'Glory Be',
  sourceText: 'Glory be to the Father, and to the Son, and to the Holy Spirit.',
  targetText: 'Slava Ocu i Sinu i Duhu Svetomu.',
  fixedForm: false,
  note: null,
  createdAt: new Date('2026-11-01T10:00:00Z'),
  updatedAt: new Date('2026-11-02T10:00:00Z'),
  sourceProject: exodus,
  createdBy: someone,
  updatedBy: someone,
};

const list: StandardTranslationsPage = {
  rows: [gloryBe],
  total: 1,
  selection: { includeGeneral: true, projectIds: [exodus.id] },
  scopes: {
    general: 0,
    projects: [
      { ...exodus, count: 1 },
      { ...lent, count: 12 },
    ],
  },
};

function renderPage({ page = list }: { page?: StandardTranslationsPage } = {}) {
  const { TestRouter, pushed } = createTestRouter('/standard-translations', 'lang=hr');
  render(
    <TestRouter>
      <StandardTranslationsClient
        languages={[{ id: 'lang-hr', code: 'hr', name: 'Croatian' }]}
        selectedCode="hr"
        list={page}
        q=""
        page={1}
      />
    </TestRouter>,
  );
  return pushed;
}

test('a team member gets Add and the actions of each row', () => {
  renderPage({ page: { ...list, rows: [gloryBe, { ...gloryBe, id: 'entry-amen', name: 'Amen', sourceProject: null }] } });

  assert.ok(screen.getByRole('button', { name: 'Add' }));
  assert.ok(screen.getByRole('button', { name: 'Edit Glory Be' }));
  assert.ok(screen.getByRole('button', { name: 'Delete Glory Be' }));
  assert.ok(screen.getByRole('button', { name: 'Move Glory Be to all projects' }));

  // A general entry applies to all projects already.
  assert.ok(screen.getByRole('button', { name: 'Edit Amen' }));
  assert.equal(screen.queryByRole('button', { name: 'Move Amen to all projects' }), null);
});

test('Delete asks before it deletes', async () => {
  renderPage();

  fireEvent.click(screen.getByRole('button', { name: 'Delete Glory Be' }));

  assert.ok(await screen.findByRole('alertdialog', { name: 'Delete this standard translation?' }));
});

test('an empty table says the scope hides entries when the language has some', () => {
  renderPage({
    page: {
      ...list,
      rows: [],
      total: 0,
      selection: { includeGeneral: true, projectIds: [] },
      scopes: { general: 0, projects: [{ ...exodus, count: 0 }, { ...lent, count: 12 }] },
    },
  });

  assert.ok(screen.getByText('No standard translations in this scope'));
  assert.equal(screen.queryByText('No standard translations yet'), null);
});

test('an empty table invites the first entry when the language has none', () => {
  renderPage({
    page: {
      ...list,
      rows: [],
      total: 0,
      scopes: { general: 0, projects: [{ ...exodus, count: 0 }] },
    },
  });

  assert.ok(screen.getByText('No standard translations yet'));
});
