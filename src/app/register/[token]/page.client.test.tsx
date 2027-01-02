import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { cleanup, render } from '@testing-library/react';
import { ProjectRole } from '@/generated/prisma/enums';
import { createTestRouter } from '../../../../tests/next-router';
import RegisterClient from './page.client';

/** What an invited person is told before they create an account. */

afterEach(cleanup);

function renderInvitation(role: ProjectRole, languages: string[]) {
  const { TestRouter } = createTestRouter('/register/token');
  const { container } = render(
    <TestRouter>
      <RegisterClient token="token" validation={{ valid: true, inviterName: 'Fr. Thomas More', role, languages }} />
    </TestRouter>,
  );
  return container.textContent ?? '';
}

test('a reviewer reads their role, languages and what reviewing means', () => {
  const text = renderInvitation(ProjectRole.REVIEWER, ['French', 'Slovak']);
  assert.match(text, /invited by Fr\. Thomas More/);
  assert.match(text, /joining as a Reviewer for French and Slovak\./);
  assert.match(text, /check translations/);
});

test('a translator without languages reads that they will be assigned', () => {
  const text = renderInvitation(ProjectRole.TRANSLATOR, []);
  assert.match(text, /joining as a Translator\./);
  assert.match(text, /translate documents/);
  assert.match(text, /assign your languages/);
});
