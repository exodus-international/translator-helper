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
  languageOption,
  languageSelect,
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

Then(
  'I should be able to choose {string} but not {string}',
  async ({ page }, offered: string, missing: string) => {
    await languageSelect(page).click();
    await expect(languageOption(page, offered)).toBeVisible();
    await expect(languageOption(page, missing)).toHaveCount(0);
  },
);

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
    await expect(dialog.getByRole('textbox', { name: /^Standard translation · / })).toHaveValue(translation);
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
  await expect(applyAllButton(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Use', exact: true })).toHaveCount(0);
});
