/**
 * Renders a recording (see recorder.ts) into the finished film.
 *
 *   tsx demos/film/render.ts <output.mp4>       the film, with a poster beside it
 *   tsx demos/film/render.ts --at 12.5,40 <dir>  single moments, to check them
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, type Page } from '@playwright/test';
import { FILM_DIR } from './recorder';

const FPS = Number(process.env.FILM_FPS ?? 30);
const WORKERS = Math.min(6, Math.max(1, os.cpus().length - 4));

/** The functions player.html offers. */
declare global {
  interface Window {
    load(recording: unknown): Promise<number>;
    stateAt(seconds: number): unknown;
    draw(state: unknown): Promise<void>;
  }
}

async function openPlayer(): Promise<{ page: Page; length: number; close: () => Promise<void> }> {
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto(pathToFileURL(path.join(__dirname, 'player.html')).href);
  const recording = JSON.parse(fs.readFileSync(path.join(FILM_DIR, 'log.json'), 'utf8'));
  const length = await page.evaluate((log) => window.load(log), recording);
  return { page, length, close: () => browser.close() };
}

async function moments(times: number[], dir: string) {
  const { page, length, close } = await openPlayer();
  console.log(`The film is ${length.toFixed(1)}s long`);
  fs.mkdirSync(dir, { recursive: true });
  for (const time of times) {
    await page.evaluate((t) => window.draw(window.stateAt(t)), time);
    await page.screenshot({ path: path.join(dir, `${time}.jpg`), type: 'jpeg', quality: 85 });
  }
  await close();
}

async function film(output: string) {
  const dir = path.join(FILM_DIR, 'rendered');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });

  const file = (frame: number) => path.join(dir, `${String(frame).padStart(6, '0')}.jpg`);
  const players = await Promise.all(Array.from({ length: WORKERS }, openPlayer));
  const total = Math.floor(players[0].length * FPS);
  await Promise.all(
    players.map(async ({ page, close }, worker) => {
      const [from, to] = [worker, worker + 1].map((n) => Math.floor((total * n) / WORKERS));
      let drawn = '';
      for (let frame = from; frame < to; frame++) {
        const state = await page.evaluate((t) => JSON.stringify(window.stateAt(t)), frame / FPS);
        if (state === drawn) {
          fs.linkSync(file(frame - 1), file(frame));
          continue;
        }
        await page.evaluate((next) => window.draw(JSON.parse(next)), state);
        await page.screenshot({ path: file(frame), type: 'jpeg', quality: 95 });
        drawn = state;
      }
      await close();
    }),
  );

  fs.mkdirSync(path.dirname(output), { recursive: true });
  const ffmpeg = (...args: string[]) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
  // yuv420p and the index at the front, so it plays in every browser and starts at once.
  const encoding = ['-c:v', 'libx264', '-preset', 'slow', '-tune', 'animation', '-crf', '25', '-pix_fmt', 'yuv420p', '-movflags', '+faststart'];
  ffmpeg('-framerate', String(FPS), '-i', path.join(dir, '%06d.jpg'), ...encoding, output);
  // The title card, once its words are in.
  ffmpeg('-ss', '3.6', '-i', output, '-frames:v', '1', '-q:v', '3', output.replace(/\.mp4$/, '.jpg'));
  fs.rmSync(dir, { recursive: true });
  console.log(`✓ ${output} (${players[0].length.toFixed(1)}s, ${(fs.statSync(output).size / 1e6).toFixed(1)} MB)`);
}

const args = process.argv.slice(2);
const work = args[0] === '--at' ? moments(args[1].split(',').map(Number), args[2]) : film(path.resolve(args[0] ?? path.join(FILM_DIR, 'film.mp4')));
work.catch((error) => {
  console.error(error);
  process.exit(1);
});
