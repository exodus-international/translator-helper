import { expect } from '@playwright/test';
import type { DocumentStatus } from '@/generated/prisma/enums';
import { Given, When, Then } from './fixtures';
import { cardIn, dragCard, openProjectBoard } from '../support/project-board';

Given('I open the {string} board in {string}', async ({ page }, projectSlug: string, languageCode: string) => {
  await openProjectBoard(page, projectSlug, languageCode);
});

When('I drag {string} from {string} to {string}', async ({ page }, title: string, from: string, to: string) => {
  await dragCard(page, title, from as DocumentStatus, to as DocumentStatus);
});

Then('I should be told {string}', async ({ page }, message: string) => {
  await expect(page.getByText(message)).toBeVisible();
});

Then('the card {string} should be in {string}', async ({ page }, title: string, status: string) => {
  await expect(cardIn(page, title, status as DocumentStatus)).toBeVisible();
});
