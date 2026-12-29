import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Locator, type Page } from '@playwright/test';
import { SEED_PASSWORD } from '../../e2e/support/identities';
import { DEMO_VIEWPORT } from '../playwright.config';

export const FILM_DIR = path.resolve(__dirname, '..', 'output', 'film');

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What the player reads: the frames as the browser painted them, and what the scene said about them. Times are ms. */
interface FilmLog {
  viewport: { width: number; height: number };
  chapters: string[];
  frames: { t: number; file: string }[];
  events: FilmEvent[];
  end: number;
}

type FilmEvent = { t: number } & (
  | { type: 'move'; x: number; y: number }
  | { type: 'press' }
  | { type: 'caption'; chapter: number; title: string; body: string }
  | { type: 'camera'; rect: Rect | null }
  | { type: 'spot'; rects: Rect[] }
  | { type: 'card'; name: string | null }
  | { type: 'cut'; until: number }
  | { type: 'speed'; until: number; factor: number }
);

type Target = Locator | Rect;

/**
 * Records the app for a film: every painted frame at twice the viewport's
 * resolution, so the player can zoom in without blur, and a log of the
 * pointer, captions, zooms and highlights for it to draw.
 *
 * Playwright's own video is a fixed low bitrate at 1x, which is fine for the
 * release-note GIFs but not for this.
 */
export async function record(
  options: { email: string; chapters: string[]; url: string },
  scene: (film: Film) => Promise<void>,
) {
  fs.rmSync(FILM_DIR, { recursive: true, force: true });
  fs.mkdirSync(path.join(FILM_DIR, 'frames'), { recursive: true });
  // The scale has to come from the browser itself: the screencast ignores an emulated one.
  const browser = await chromium.launch({
    args: [
      '--force-device-scale-factor=2',
      `--window-size=${DEMO_VIEWPORT.width},${DEMO_VIEWPORT.height}`,
      '--hide-scrollbars',
    ],
  });
  const context = await browser.newContext({ viewport: null, baseURL: options.url, colorScheme: 'light' });
  try {
    await context.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        const style = document.createElement('style');
        style.textContent = 'nextjs-portal { display: none !important; }';
        document.head.append(style);
      });
    });
    const page = await context.newPage();
    const film = new Film(page, options.chapters);
    await film.signIn(options.email);
    await film.start();
    await scene(film);
    await film.stop();
  } catch (error) {
    // The last thing on screen says more than a locator timing out.
    await context.pages()[0]?.screenshot({ path: path.join(FILM_DIR, 'failed.png') });
    throw error;
  } finally {
    await browser.close();
  }
}

class Film {
  private readonly log: FilmLog;
  private readonly writes: Promise<void>[] = [];
  private chapter = 0;

  constructor(
    readonly page: Page,
    chapters: string[],
  ) {
    this.log = { viewport: DEMO_VIEWPORT, chapters, frames: [], events: [], end: 0 };
    const { move, down } = page.mouse;
    page.mouse.move = async (x, y, options) => {
      this.log.events.push({ t: Date.now(), type: 'move', x, y });
      await move.call(page.mouse, x, y, options);
    };
    page.mouse.down = async (options) => {
      this.log.events.push({ t: Date.now(), type: 'press' });
      await down.call(page.mouse, options);
    };
  }

  async signIn(email: string) {
    await this.page.goto('/login');
    await this.page.getByLabel('Email').fill(email);
    await this.page.getByLabel('Password').fill(SEED_PASSWORD);
    await this.page.getByRole('button', { name: 'Login' }).click();
    await this.page.waitForURL('**/dashboard', { timeout: 120_000 });
  }

  async start() {
    const cdp = await this.page.context().newCDPSession(this.page);
    cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      const file = `${String(this.log.frames.length).padStart(6, '0')}.jpg`;
      this.log.frames.push({ t: (metadata.timestamp ?? Date.now() / 1000) * 1000, file });
      this.writes.push(fs.promises.writeFile(path.join(FILM_DIR, 'frames', file), Buffer.from(data, 'base64')));
      // The last acknowledgements can arrive after the page has closed.
      cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    });
    await cdp.send('Page.startScreencast', {
      format: 'jpeg',
      quality: 92,
      maxWidth: DEMO_VIEWPORT.width * 2,
      maxHeight: DEMO_VIEWPORT.height * 2,
    });
  }

  async stop() {
    this.log.end = Date.now();
    await Promise.all(this.writes);
    fs.writeFileSync(path.join(FILM_DIR, 'log.json'), JSON.stringify(this.log));
  }

  /** Rests long enough to read or see something. A rehearsal (FILM_REHEARSAL=1) hardly waits. */
  hold(ms: number) {
    return this.page.waitForTimeout(process.env.FILM_REHEARSAL ? ms / 12 : ms);
  }

  startChapter(number: number) {
    this.chapter = number;
  }

  caption(title: string, body = '') {
    this.log.events.push({ t: Date.now(), type: 'caption', chapter: this.chapter, title, body });
  }

  /** Frames the camera on something, or on the whole window without a target. */
  async zoom(...targets: Target[]) {
    const rect = targets.length ? await boxAround(...targets) : null;
    this.log.events.push({ t: Date.now(), type: 'camera', rect });
  }

  /** Dims everything but these, or nothing without a target. */
  async spotlight(...targets: Target[]) {
    this.log.events.push({ t: Date.now(), type: 'spot', rects: await Promise.all(targets.map(rectOf)) });
  }

  /** Covers the window with one of the player's cards while `work` prepares what is behind it. */
  async card(name: string, ms: number, work?: () => Promise<void>) {
    const t = Date.now();
    this.log.events.push({ t, type: 'card', name });
    await work?.();
    const spent = Date.now() - t;
    if (spent > ms) this.log.events.push({ t: t + ms / 2, type: 'cut', until: t + ms / 2 + (spent - ms) });
    else await this.hold(ms - spent);
    this.log.events.push({ t: Date.now(), type: 'card', name: null });
  }

  /** Leaves out whatever happens meanwhile, such as a page loading. */
  async offCamera(work: () => Promise<void>) {
    const t = Date.now();
    await work();
    this.log.events.push({ t, type: 'cut', until: Date.now() });
  }

  /** Plays a wait in `ms` of film, however long it really took. */
  async inFilmTime(ms: number, work: () => Promise<void>) {
    const t = Date.now();
    await work();
    const spent = Date.now() - t;
    if (spent > ms) this.log.events.push({ t, type: 'speed', until: t + spent, factor: spent / ms });
  }
}

async function rectOf(target: Target): Promise<Rect> {
  if ('width' in target) return target;
  const box = await target.boundingBox();
  if (!box) throw new Error(`Not visible: ${target}`);
  return box;
}

function union(rects: Rect[]): Rect {
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  return {
    x,
    y,
    width: Math.max(...rects.map((r) => r.x + r.width)) - x,
    height: Math.max(...rects.map((r) => r.y + r.height)) - y,
  };
}

/** One box around several things, to highlight them as one. */
export async function boxAround(...targets: Target[]): Promise<Rect> {
  return union(await Promise.all(targets.map(rectOf)));
}

/** The box around the lines of an editor that hold any of these phrases. */
export async function linesWith(pane: Locator, ...phrases: string[]): Promise<Rect> {
  return boxAround(...phrases.map((phrase) => pane.locator('.cm-line').filter({ hasText: phrase }).first()));
}

/** Where a phrase starts and ends on screen, also when it wraps onto more than one line. */
export async function phraseEnds(pane: Locator, phrase: string) {
  const ends = await pane.evaluate((root, text) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const index = node.textContent?.indexOf(text) ?? -1;
      if (index < 0) continue;
      const range = document.createRange();
      range.setStart(node, index);
      range.setEnd(node, index + text.length);
      const rects = [...range.getClientRects()].filter((rect) => rect.width > 0);
      const [first, last] = [rects[0], rects[rects.length - 1]];
      return {
        start: { x: first.left + 1, y: (first.top + first.bottom) / 2 },
        end: { x: last.right - 1, y: (last.top + last.bottom) / 2 },
      };
    }
    return null;
  }, phrase);
  if (!ends) throw new Error(`Phrase not found in a single text node: ${phrase}`);
  return ends;
}

/** Scrolls something into view at a pace the viewer can follow. */
export async function scrollTo(target: Locator, block: 'start' | 'center' | 'end') {
  await target.evaluate((element, where) => element.scrollIntoView({ behavior: 'smooth', block: where }), block);
  await target.page().waitForTimeout(900);
}
