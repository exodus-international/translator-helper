import * as Sentry from '@sentry/nextjs';

export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('../sentry.server.config');
  }

  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('../sentry.edge.config');
  }
}

export async function onRequestError(...args: Parameters<typeof Sentry.captureRequestError>) {
  // Naming the user reads the database, which the edge runtime cannot do.
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { reportRequestError } = await import('./lib/request-error');
    await reportRequestError(...args);
    return;
  }
  Sentry.captureRequestError(...args);
}
