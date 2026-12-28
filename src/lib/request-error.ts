import * as Sentry from '@sentry/nextjs';
import { auth } from './auth';
import { describeUser, sentryUser, type ErrorUser } from './error-user';

type RequestErrorArgs = Parameters<typeof Sentry.captureRequestError>;

/**
 * Looked up from the failed request's own cookies. `headers()` is not available
 * in Next's error hook, and a user remembered on a shared scope could name
 * whoever made some other request.
 */
async function userOfRequest(headers: RequestErrorArgs[1]['headers']): Promise<ErrorUser | null> {
  const cookie = headers.cookie;
  if (!cookie) return null;
  try {
    const session = await auth.api.getSession({
      headers: new Headers({ cookie: Array.isArray(cookie) ? cookie.join('; ') : cookie }),
      query: { disableRefresh: true },
    });
    return session?.user ?? null;
  } catch {
    // The database may be what failed. The error is still reported, unnamed.
    return null;
  }
}

/** Reports an unhandled server error with the name and email of the person who hit it. */
export async function reportRequestError(...[error, request, context]: RequestErrorArgs): Promise<void> {
  const user = await userOfRequest(request.headers);
  const digest = (error as { digest?: string } | null)?.digest;
  console.error(
    `[Error] ${request.method} ${context.routePath} for ${describeUser(user)}: ` +
      `${JSON.stringify(error instanceof Error ? error.message : String(error))}${digest ? ` (digest ${digest})` : ''}`,
  );
  Sentry.withScope((scope) => {
    scope.setUser(sentryUser(user));
    Sentry.captureRequestError(error, request, context);
  });
}
