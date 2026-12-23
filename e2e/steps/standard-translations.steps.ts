import { expect } from '@playwright/test';
import { Given, When, Then } from './fixtures';
import {
  addStandardTranslation,
  changeStandardTranslation,
  entryRow,
  languageOption,
  languageSelect,
  openStandardTranslations,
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
