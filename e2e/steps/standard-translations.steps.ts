import { expect } from '@playwright/test';
import { Given, When, Then } from './fixtures';
import { selectSourceLine, undoInTranslation } from '../support/editor';
import {
  addFromSelection,
  addStandardTranslation,
  applyAllButton,
  changeStandardTranslation,
  deleteStandardTranslation,
  entryRow,
  languageTab,
  moveOverGeneralEntry,
  newEntryDialog,
  openStandardTranslations,
  panelRow,
  saveNewEntry,
  useStandardTextFromCard,
} from '../support/standard-translations';

Given('I open the standard translations', async ({ page }) => {
  await openStandardTranslations(page);
});

Given('I open the standard translations for {word}', async ({ page }, language: string) => {
  await openStandardTranslations(page, language);
});

When(
  'I add the standard translation {string} of {string} as {string}',
  async ({ page }, name: string, source: string, translation: string) => {
    await addStandardTranslation(page, { name, source, translation });
  },
);

When(
  'I change the standard translation {string} to {string}',
  async ({ page }, name: string, translation: string) => {
    await changeStandardTranslation(page, name, translation);
  },
);

Then(
  'the standard translation {string} should read {string}',
  async ({ page }, name: string, translation: string) => {
    await expect(entryRow(page, name)).toContainText(translation);
  },
);

Then('there should be a {string} tab', async ({ page }, language: string) => {
  await expect(languageTab(page, language)).toBeVisible();
});

Then('there should be no {string} tab', async ({ page }, language: string) => {
  await expect(languageTab(page, language)).toHaveCount(0);
});

When(
  'I add the standard translation {string} of {string} as {string} only for {string}',
  async ({ page }, name: string, source: string, translation: string, project: string) => {
    await addStandardTranslation(page, { name, source, translation, project });
  },
);

When(
  'I move the standard translation {string} to all projects, keeping it over {string}',
  async ({ page }, name: string, generalTranslation: string) => {
    await moveOverGeneralEntry(page, name, generalTranslation);
  },
);

When('I delete the standard translation {string}', async ({ page }, name: string) => {
  await deleteStandardTranslation(page, name);
});

When('I show the entries of completed projects', async ({ page }) => {
  await page.getByRole('button', { name: 'Show them' }).click();
});

Then(
  'the standard translation {string} should apply to {string}',
  async ({ page }, name: string, scope: string) => {
    await expect(entryRow(page, name).getByRole('cell', { name: scope, exact: true })).toBeVisible();
  },
);

Then('there should be no standard translation {string}', async ({ page }, name: string) => {
  // The page has to have listed something, or said there is nothing, before a
  // missing row means anything.
  await expect(page.getByText(/^\d+ (entry|entries)$/)).toBeVisible();
  await expect(entryRow(page, name)).toHaveCount(0);
});

Then('I should be told that 1 entry of completed projects is hidden', async ({ page }) => {
  await expect(page.getByText('1 entry from completed projects is hidden.')).toBeVisible();
});

// ─── In a document ────────────────────────────────────────

When(
  'I select {string} in the source and add it as a standard translation',
  async ({ page }, text: string) => {
    await selectSourceLine(page, text);
    await addFromSelection(page);
  },
);

Then(
  'the new entry should start from {string} and {string}',
  async ({ page }, source: string, translation: string) => {
    const dialog = newEntryDialog(page);
    await expect(dialog.getByLabel('Source · English')).toHaveValue(source);
    await expect(dialog.getByRole('textbox', { name: /^Standard translation · / })).toHaveText(translation);
  },
);

When('I save the new entry as {string}', async ({ page }, name: string) => {
  await saveNewEntry(page, name);
});

Then('the document should list {string} as {string}', async ({ page }, name: string, state: string) => {
  await expect((await panelRow(page, name)).getByText(state, { exact: true })).toBeVisible();
});

When('I apply all standard texts', async ({ page }) => {
  await applyAllButton(page).click();
});

When('I use the standard text of {string}', async ({ page }, name: string) => {
  await (await panelRow(page, name)).getByRole('button', { name: 'Use', exact: true }).click();
});

When('I use the standard text from the card on {string}', async ({ page }, text: string) => {
  await useStandardTextFromCard(page, text);
});

When('I undo in the translation', async ({ page }) => {
  await undoInTranslation(page);
});

Then('using standard texts should not be offered', async ({ page }) => {
  await expect(applyAllButton(page)).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Use', exact: true })).toHaveCount(0);
});
