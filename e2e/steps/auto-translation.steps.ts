import { expect, type Page } from '@playwright/test';
import { Given, When, Then } from './fixtures';
import { languageCode } from '../support/documents';
import { replaceTranslation, waitForTranslationPane } from '../support/editor';

function card(page: Page) {
  return page.getByTestId('auto-translation-card');
}

Given('I open the {string} project in {word}', async ({ page }, slug: string, language: string) => {
  await page.goto(`/projects/${slug}?lang=${languageCode(language)}`);
  await expect(card(page)).toBeVisible();
});

When('I turn on AI translation for {int} document(s)', async ({ page }, count: number) => {
  const toggle = card(page).getByRole('switch', { name: 'AI translation' });
  await expect(toggle).not.toBeChecked();
  await toggle.click();

  // The confirmation says how many documents it will draft before anything starts.
  const dialog = page.getByRole('alertdialog', { name: /Turn on AI translation/ });
  await expect(dialog).toBeVisible();
  const label = count === 1 ? '1 document' : `${count} documents`;
  await expect(dialog).toContainText(`draft ${label}`);
  await dialog.getByRole('button', { name: `Translate ${label}` }).click();

  await expect(toggle).toBeChecked();
});

Then('AI translation should report {int} of {int} translated', async ({ page }, done: number, total: number) => {
  // The worker drafts in the background; the card polls until it is done.
  await expect(card(page).getByText(`${done} of ${total} translated`)).toBeVisible({ timeout: 45_000 });
  await expect(card(page).getByText('Done', { exact: true })).toBeVisible();
});

Then('{string} should be marked as AI-translated on the board', async ({ page }, title: string) => {
  // The board reloads when the card sees a new draft land.
  const onBoard = page.getByRole('link').filter({ hasText: title }).filter({ hasText: 'AI-translated' });
  await expect(onBoard.first()).toBeVisible({ timeout: 15_000 });
});

Then('the translation should be marked as AI-translated', async ({ page }) => {
  await expect(page.getByText('AI-translated', { exact: true })).toBeVisible();
  await expect(page.getByRole('status', { name: 'Document status' })).toHaveText('In review');
  await expect(page.getByRole('tab', { name: 'English source' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: 'Approve translation' })).toBeVisible();
  const format = page.getByRole('tablist', { name: 'Translation format' });
  await expect(format.getByRole('tab', { name: 'Preview' })).toHaveAttribute('aria-selected', 'true');
});

Then('the translation preview should contain {string}', async ({ page }, text: string) => {
  const format = page.getByRole('tablist', { name: 'Translation format' });
  const translation = format.locator('xpath=ancestor::*[@data-slot="card"]');
  await expect(translation.locator('.reader-viewport')).toContainText(text);
});

When('I generate an alternative from the English preview with guidance {string}', async ({ page }, guidance: string) => {
  await page.getByText(/Today marks the beginning of your 90-day journey/).evaluate((paragraph) => {
    const range = document.createRange();
    range.selectNodeContents(paragraph);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
  });
  await page.getByRole('button', { name: 'Suggest translation', exact: true }).click();
  await expect(page.getByLabel('Guidance (optional)')).toBeFocused();
  await page.getByLabel('Guidance (optional)').fill(guidance);
  await page.getByRole('button', { name: 'Generate alternative' }).click();
});

Then('the suggested translation should read {string}', async ({ page }, text: string) => {
  await expect(page.getByRole('region', { name: 'French alternative' })).toContainText(text);
});

When('I replace the first word of the translation with the alternative and save', async ({ page }) => {
  await page.getByRole('button', { name: 'Choose text to replace' }).click();
  const replace = page.getByRole('button', { name: 'Replace selection' });
  await expect(replace).toBeDisabled();
  await page.getByRole('button', { name: 'Back to alternative' }).click();
  await expect(page.getByText('Votre chemin commence aujourd’hui.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Choose text to replace' }).click();
  const editor = page.getByRole('textbox', { name: 'Translation', exact: true });
  await expect(editor).toBeFocused();
  await page.keyboard.press('ControlOrMeta+Home');
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  await expect(replace).toBeEnabled();
  await replace.click();
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await expect(page.getByText('Changes saved successfully!')).toBeVisible();
  const format = page.getByRole('tablist', { name: 'Translation format' });
  await format.getByRole('tab', { name: 'Markdown' }).click();
  await expect(editor).toHaveText(/Votre chemin commence aujourd’hui. STUB/);
  await format.getByRole('tab', { name: 'Preview' }).click();
});

When('I edit the translation in review to read {string}', async ({ page }, text: string) => {
  const reference = page.getByRole('tab', { name: 'Original AI draft' });
  await reference.click();
  await page.getByRole('button', { name: 'Edit translation' }).click();
  await expect(reference).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('textbox', { name: 'Original AI draft' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve translation' })).toHaveCount(0);
  await waitForTranslationPane(page);
  await replaceTranslation(page, text);
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await expect(page.getByText('Changes saved successfully!')).toBeVisible();
});

Then(
  'the changes from the AI draft should show {string} replaced by {string}',
  async ({ page }, original: string, edited: string) => {
    await expect(page.getByRole('tab', { name: 'Original AI draft' })).toHaveAttribute('aria-selected', 'true');
    const aiDraft = page.getByRole('textbox', { name: 'Original AI draft' });
    const translation = page.getByRole('textbox', { name: 'Translation' });
    await expect(aiDraft).toContainText(original);
    await expect(translation).toContainText(edited);
    await expect(aiDraft.locator('.review-change-original').first()).toBeVisible();
    await expect(translation.locator('.review-change-current').first()).toBeVisible();
    await page.getByRole('tab', { name: 'English source' }).click();
    await expect(page.getByRole('tablist', { name: 'Translation format' }).getByRole('tab', { name: 'Preview' }))
      .toHaveAttribute('aria-selected', 'true');
  },
);

When('I approve the AI translation from the review workspace', async ({ page }) => {
  await page.getByRole('button', { name: 'Approve translation' }).click();
});
