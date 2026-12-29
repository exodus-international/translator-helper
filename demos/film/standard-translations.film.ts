import 'dotenv/config';
import { expect } from '@playwright/test';
import { sourcePane, translationPane } from '../../e2e/support/editor';
import { click, glideTo, phraseBounds, selectBetween } from '../support/stage';
import { boxAround, linesWith, phraseEnds, record, scrollTo } from './recorder';
import { withServer } from './server';

const CHAPTERS = ['The dictionary', 'AI translation', 'Checking a translation', 'Adding from a document'];

withServer((url) =>
  record({ email: 'reviewer@example.org', chapters: CHAPTERS, url }, async (film) => {
    const { page } = film;
    const row = (name: string) => page.getByRole('row').filter({ has: page.getByRole('cell', { name, exact: true }) });
    const panel = page.getByRole('button', { name: /^Standard translations/ }).last();

    // The autosave's message lands on the panel, over what the film is about to show.
    const savedAndGone = () =>
      film.offCamera(async () => {
        const message = page.getByText('Translation saved successfully!');
        await expect(message.first()).toBeVisible({ timeout: 15_000 });
        await expect(message).toHaveCount(0, { timeout: 15_000 });
      });

    // Opened once off camera, so nothing compiles on camera.
    await film.offCamera(async () => {
      for (const day of [21, 22]) await page.goto(`/documents/exodus90/ex90-day-${day}/hr`);
      await expect(translationPane(page)).toBeVisible();
      await page.goto('/standard-translations?lang=hr');
      await expect(row('Glory Be')).toBeVisible();
    });

    await film.card('title', 4600);
    await film.card('problem', 8200);

    // --- 1. The dictionary ---
    film.startChapter(0);
    film.caption(
      'Each language team keeps one dictionary',
      'Prayers, headings and fixed phrases, each with the translation your team agreed on.',
    );
    await film.hold(4200);

    film.caption('Find it in the sidebar', 'Everyone on the language team can add, edit and delete entries.');
    await film.zoom({ x: 0, y: 0, width: 760, height: 460 });
    await film.hold(800);
    await film.spotlight(page.locator('a[href="/standard-translations"]'));
    await film.hold(3400);

    film.caption(
      'For every project, or just one',
      'When both exist for the same text, the project’s own entry is used.',
    );
    await film.spotlight();
    await film.zoom(row('Weekly meeting').getByText('Exodus90 2026'), row('Glory Be').getByText('All projects'));
    await film.hold(900);
    await film.spotlight(
      row('Weekly meeting').getByText('Exodus90 2026'),
      row('Liturgy of the Hours').getByText('All projects'),
    );
    await film.hold(4000);
    await film.spotlight();
    await film.zoom();
    await film.hold(600);

    await click(page, page.getByRole('button', { name: 'Edit Program name' }), 900);
    const editing = page.getByRole('dialog', { name: 'Edit standard translation' });
    await expect(editing).toBeVisible();
    await film.hold(400);
    film.caption(
      'Fixed form is for words that never change',
      'Exodus 90 or Amen stay exactly as written, even in the middle of a sentence.',
    );
    const fixedForm = await boxAround(
      editing.getByRole('checkbox', { name: 'Fixed form' }),
      editing.getByText(/^Use exactly as written/),
    );
    await film.zoom(fixedForm);
    await film.hold(900);
    await film.spotlight(fixedForm);
    await film.hold(4000);
    await film.spotlight();
    await film.zoom();

    // --- 2. AI translation ---
    await film.offCamera(async () => {
      await page.goto('/documents/exodus90/ex90-day-21/hr');
      await expect(translationPane(page)).toBeVisible();
      await expect(panel).toBeVisible();
      await page.getByRole('button', { name: 'Toggle Sidebar' }).first().click();
      await page.mouse.move(720, 860);
      await film.hold(1000);
    });
    film.startChapter(1);
    const source = sourcePane(page);
    const pane = translationPane(page);
    film.caption('Start with a document in English', 'This one has the Glory Be, a closing prayer and a few fixed phrases.');
    await film.hold(1400);
    await film.spotlight(await linesWith(source, 'Glory be', 'as it was'), await linesWith(source, 'Lord Jesus Christ'));
    await film.hold(2800);
    await film.spotlight();
    film.caption(
      'AI translate looks for your standard texts first',
      'It finds them however the document breaks the lines or formats the text.',
    );
    await click(page, page.getByRole('button', { name: 'AI translate' }), 1000);
    await film.inFilmTime(3800, () => expect(pane).toContainText('Slava Ocu', { timeout: 120_000 }));
    await film.hold(1200);

    const gloryBe = await linesWith(pane, 'Slava Ocu', 'Kako bijaše');
    film.caption('Your team’s wording, word for word', 'The AI translates around the Glory Be. It never rewrites it.');
    await film.zoom(gloryBe);
    await film.hold(900);
    await film.spotlight(gloryBe);
    await film.hold(4000);
    film.caption(
      'The layout comes from the document',
      'The quotation, the italics and the audio pause stay where the English has them.',
    );
    await film.hold(4200);
    await film.spotlight();

    // The model declines the term; a draft that words it another way needs another take.
    const term = await phraseBounds(pane, 'znakom križa');
    film.caption(
      'Inside a sentence, the grammar still works',
      'The dictionary has “znak križa”. This sentence needs “znakom križa”, so only the ending changes.',
    );
    await film.zoom(await linesWith(pane, 'znakom križa'));
    await film.hold(900);
    await film.spotlight({ x: term.start.x, y: term.start.y - 10, width: term.end.x - term.start.x, height: 20 });
    await film.hold(5200);
    await film.spotlight();
    await film.zoom();
    await film.hold(900);

    // --- 3. Checking a translation ---
    await film.offCamera(async () => {
      await page.goto('/documents/exodus90/ex90-day-22/hr');
      await expect(pane).toBeVisible();
      await expect(panel).toContainText('to check');
      await film.hold(800);
    });
    film.startChapter(2);
    film.caption('Translated by hand? It’s checked as you write', 'Violet matches the standard. Amber differs from it.');
    await film.hold(4200);

    await click(page, panel, 900);
    const list = page.getByRole('list', { name: 'Standard translations' });
    await expect(list).toBeVisible();
    const applyAll = page.getByRole('button', { name: 'Apply all standard texts' });
    await scrollTo(applyAll, 'end');
    film.caption(
      'The panel lists every standard text',
      'You see which are used, which have changed and which are missing.',
    );
    await film.zoom(panel, applyAll);
    await film.hold(4600);
    await film.zoom();
    await film.hold(700);

    film.caption('Point at the amber text to see why', 'The card shows exactly which word is different.');
    const changed = await phraseBounds(pane, 'Kako bijaše na početku');
    await glideTo(page, (changed.start.x + changed.end.x) / 2, changed.start.y, 1000);
    const use = page.getByRole('button', { name: 'Use standard text' }).last();
    await expect(use).toBeVisible();
    await film.hold(400);
    await film.zoom(use, await linesWith(pane, 'Kako bijaše'));
    await film.hold(4200);
    film.caption('One click puts it right', 'The layout stays, and one undo brings your text back.');
    await click(page, use, 700);
    await expect(pane).toContainText('sada i vazda');
    await glideTo(page, 720, 860, 800);
    await film.hold(2600);
    await savedAndGone();

    film.caption('Or correct everything at once', 'Apply all standard texts takes care of every changed one.');
    await film.zoom(panel, applyAll);
    await film.hold(1300);
    await click(page, applyAll, 900);
    await expect(pane).toContainText('smiluj se meni grešniku');
    await film.hold(2200);
    await film.zoom();
    // Off the messages: they stay for as long as the pointer rests on them.
    await glideTo(page, 720, 760, 800);
    await film.hold(500);
    await savedAndGone();

    // --- 4. Adding from a document ---
    film.startChapter(3);
    film.caption('Found something worth keeping?', 'Select it in the English text and add it to the dictionary.');
    const holySpirit = await phraseEnds(source, 'Come, Holy Spirit, fill the hearts of your faithful.');
    await selectBetween(page, holySpirit.start, holySpirit.end);
    const add = page.getByRole('button', { name: 'Add standard translation' });
    await expect(add).toBeVisible();
    await film.hold(1600);
    await click(page, add);
    const adding = page.getByRole('dialog', { name: 'Add standard translation' });
    await expect(adding).toBeVisible();
    await film.hold(500);
    film.caption(
      'The form is already filled in',
      'The translation is taken from the same lines of your document. Check it, name it and save.',
    );
    await film.zoom(adding);
    await film.hold(2600);
    await click(page, adding.getByLabel(/^Name/));
    await page.keyboard.type('Come, Holy Spirit', { delay: 55 });
    await expect(adding.getByLabel(/^Name/)).toHaveValue('Come, Holy Spirit');
    await film.hold(700);
    await click(page, adding.getByRole('button', { name: 'Save standard translation' }));
    await expect(adding).toBeHidden();
    await film.zoom();
    film.caption('Ready for the whole team', 'From now on, every Croatian document uses this wording.');
    const added = list.getByRole('listitem').filter({ hasText: 'Come, Holy Spirit' });
    await expect(added).toBeVisible();
    await scrollTo(added, 'center');
    await film.hold(500);
    await film.spotlight(added);
    await film.hold(3800);
    await film.spotlight();

    await film.card('end', 7600);
  }),
).catch((error) => {
  console.error(error);
  process.exit(1);
});
