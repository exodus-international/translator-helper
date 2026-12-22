import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Drives the Standard translations page and its add/edit dialog.
 *
 * The language is picked from a select and entries are table rows named by their text, so both
 * are reached by role. A row's actions are buttons named after its entry.
 */

/** The dialog's translation field, which is named after the language. */
const TRANSLATION = /^Standard translation · /;

export async function openStandardTranslations(page: Page, language?: string) {
  await page.goto('/standard-translations');
  await expect(page.getByRole('heading', { name: 'Standard translations' })).toBeVisible();
  if (language) {
    await languageSelect(page).click();
    await languageOption(page, language).click();
    // The select follows the page's address, so it changes once the language's entries are there.
    await expect(languageSelect(page)).toContainText(language);
  }
}

export function languageSelect(page: Page): Locator {
  return page.getByRole('combobox', { name: 'Language' });
}

export function languageOption(page: Page, language: string): Locator {
  return page.getByRole('option', { name: language, exact: true });
}

export function entryRow(page: Page, name: string): Locator {
  return page.getByRole('row').filter({ has: page.getByRole('cell', { name, exact: true }) });
}

async function save(dialog: Locator) {
  await dialog.getByRole('button', { name: 'Save standard translation' }).click();
  // Closing is what says it saved: an error keeps the dialog open and says why.
  await expect(dialog).toBeHidden();
}

export async function addStandardTranslation(
  page: Page,
  entry: { name: string; source: string; translation: string },
) {
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add standard translation' });
  await dialog.getByLabel(/^Name/).fill(entry.name);
  await dialog.getByLabel('Source · English').fill(entry.source);
  await dialog.getByLabel(TRANSLATION).fill(entry.translation);
  await save(dialog);
}

export async function changeStandardTranslation(page: Page, name: string, translation: string) {
  await page.getByRole('button', { name: `Edit ${name}`, exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit standard translation' });
  await dialog.getByLabel(TRANSLATION).fill(translation);
  await save(dialog);
}
