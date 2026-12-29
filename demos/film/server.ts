import { spawn } from 'node:child_process';

const PORT = 3500;
const DATABASE_URL = process.env.DATABASE_URL ?? '';

/** Runs the app on the film's own database and port while `work` records it. */
export async function withServer(work: (url: string) => Promise<void>) {
  if (!DATABASE_URL.endsWith('/translation_helper_film')) {
    throw new Error('The film records on its own database: set DATABASE_URL to translation_helper_film.');
  }
  const url = `http://localhost:${PORT}`;
  const server = spawn('./node_modules/.bin/next', ['dev', '--port', String(PORT)], {
    env: { ...process.env, NEXT_PUBLIC_APP_URL: url, PORT: String(PORT) },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  try {
    await answering(url);
    await work(url);
  } finally {
    server.kill();
  }
}

async function answering(url: string) {
  for (let attempt = 0; attempt < 120; attempt++) {
    const response = await fetch(`${url}/login`).catch(() => null);
    if (response?.ok) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`The app did not start on ${url}`);
}
