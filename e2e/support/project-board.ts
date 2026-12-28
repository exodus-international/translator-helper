import { expect, type Locator, type Page } from '@playwright/test';
import type { DocumentStatus } from '@/generated/prisma/enums';
import { statusName } from './status';

/** Drives a project's board: columns are groups named after their status, cards are named after their document. */
export async function openProjectBoard(page: Page, projectSlug: string, languageCode: string) {
  await page.goto(`/projects/${projectSlug}?lang=${languageCode}`);
}

function column(page: Page, status: DocumentStatus): Locator {
  return page.getByRole('group', { name: statusName(status), exact: true });
}

export function cardIn(page: Page, title: string, status: DocumentStatus): Locator {
  return column(page, status).getByRole('button', { name: title, exact: true });
}

/** Picks the card up by its title, the way people do, and drops it low in the other column. */
export async function dragCard(page: Page, title: string, from: DocumentStatus, to: DocumentStatus) {
  const card = cardIn(page, title, from);
  await expect(card).toBeVisible();
  const start = await card.getByText(title).boundingBox();
  const target = await column(page, to).boundingBox();
  if (!start || !target) throw new Error('The card or the column has no position.');
  await page.mouse.move(start.x + 20, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x + target.width / 2, target.y + target.height * 0.4, { steps: 12 });
  await page.mouse.up();
}
