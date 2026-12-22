import { expect, type Locator, type Page } from '@playwright/test';
import { translationPane } from './editor';

/**
 * Drives the Standard translations page and its add/edit dialog.
 *
 * Languages are tabs and entries are table rows named by their text, so both
 * are reached by role. The translation field is the app's code editor, a
 * textbox named after the language, typed into from the keyboard for the
 * reason `editor.ts` gives. The document panel's card and the hover card in the
 * editor are here too: they are the same entries, met inside a document.
 */

export async function openStandardTranslations(page: Page, language?: string) {
  await page.goto('/standard-translations');
  await expect(page.getByRole('heading', { name: 'Standard translations' })).toBeVisible();
  if (language) {
    const tab = languageTab(page, language);
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
  }
}

export function languageTab(page: Page, language: string): Locator {
  return page.getByRole('tab', { name: language, exact: true });
}

export function entryRow(page: Page, name: string): Locator {
  return page.getByRole('row').filter({ has: page.getByRole('cell', { name, exact: true }) });
}

/** Replaces the whole translation in the dialog's editor. */
async function typeTranslation(dialog: Locator, text: string) {
  const editor = dialog.getByRole('textbox', { name: /^Standard translation · / });
  await editor.click();
  await expect(editor).toBeFocused();
  await editor.page().keyboard.press('ControlOrMeta+a');
  await editor.page().keyboard.type(text);
}

async function save(dialog: Locator) {
  await dialog.getByRole('button', { name: 'Save standard translation' }).click();
  // Closing is what says it saved: an error keeps the dialog open and says why.
  await expect(dialog).toBeHidden();
}

async function chooseAction(page: Page, name: string, action: string) {
  await page.getByRole('button', { name: `Actions for ${name}` }).click();
  await page.getByRole('menuitem', { name: action }).click();
}

export async function addStandardTranslation(
  page: Page,
  entry: { name: string; source: string; translation: string; project?: string },
) {
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add standard translation' });
  await dialog.getByLabel(/^Name/).fill(entry.name);
  await dialog.getByLabel('Source · English').fill(entry.source);
  await typeTranslation(dialog, entry.translation);
  if (entry.project) await dialog.getByRole('radio', { name: `Only ${entry.project}` }).check();
  await save(dialog);
}

export async function changeStandardTranslation(page: Page, name: string, translation: string) {
  await chooseAction(page, name, 'Edit');
  const dialog = page.getByRole('dialog', { name: 'Edit standard translation' });
  await typeTranslation(dialog, translation);
  await save(dialog);
}

/** Moves a project's entry to all projects, where a general entry with the same source is in its way. */
export async function moveOverGeneralEntry(page: Page, name: string, generalTranslation: string) {
  await chooseAction(page, name, 'Move to all projects');
  const dialog = page.getByRole('alertdialog', { name: 'A general standard translation has the same source' });
  // Both are shown before one of them is given up.
  await expect(dialog.getByRole('region', { name: 'The general one' })).toContainText(generalTranslation);
  await dialog.getByRole('button', { name: 'Keep this one' }).click();
  await expect(dialog).toBeHidden();
}

export async function deleteStandardTranslation(page: Page, name: string) {
  await chooseAction(page, name, 'Delete…');
  const dialog = page.getByRole('alertdialog', { name: 'Delete this standard translation?' });
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await expect(dialog).toBeHidden();
}

// ─── In a document ────────────────────────────────────────

/** The dialog opened from text selected in the source. */
export function newEntryDialog(page: Page): Locator {
  return page.getByRole('dialog', { name: 'Add standard translation' });
}

export async function addFromSelection(page: Page) {
  await page
    .getByRole('toolbar', { name: 'Selection actions' })
    .getByRole('button', { name: 'Add standard translation' })
    .click();
}

export async function saveNewEntry(page: Page, name: string) {
  const dialog = newEntryDialog(page);
  await dialog.getByLabel(/^Name/).fill(name);
  await save(dialog);
}

/** Opens the document panel's card, which is there once the entries have loaded and the source uses one. */
async function openPanelCard(page: Page) {
  const card = page.getByRole('button', { name: /^Standard translations/ });
  await expect(card).toBeVisible();
  if ((await card.getAttribute('aria-expanded')) !== 'true') await card.click();
}

/** What the open document's panel says about an entry. */
export async function panelRow(page: Page, name: string): Promise<Locator> {
  await openPanelCard(page);
  return page.getByRole('list', { name: 'Standard translations' }).getByRole('listitem').filter({ hasText: name });
}

export function applyAllButton(page: Page): Locator {
  return page.getByRole('button', { name: 'Apply all standard texts' });
}

/**
 * Uses the standard text from the card that opens over a marked text in the translation.
 *
 * The editor marks the text on a scan of its own, which can finish after the
 * panel lists it. A pointer already resting there opens nothing, so it leaves
 * and comes back until the card is up.
 */
export async function useStandardTextFromCard(page: Page, text: string) {
  const use = page.getByRole('button', { name: 'Use standard text' });
  await expect(async () => {
    await page.mouse.move(0, 0);
    await translationPane(page).getByText(text).first().hover();
    await expect(use).toBeVisible({ timeout: 2_000 });
  }).toPass();
  await use.click();
}
