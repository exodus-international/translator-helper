import * as Sentry from '@sentry/nextjs';
import { auth } from './auth';
import { describeUser, sentryUser, type ErrorUser } from './error-user';

type RequestErrorArgs = Parameters<typeof Sentry.captureRequestError>;

/** Longer than a healthy session lookup takes, short enough not to hold the report back. */
const LOOKUP_TIMEOUT_MS = 2_000;

export interface RequestErrorDeps {
  getUser: (cookie: string) => Promise<ErrorUser | null>;
  log: (line: string) => void;
  capture: (user: ErrorUser | null, args: RequestErrorArgs) => void;
  timeoutMs: number;
}

export function createRequestErrorReport(deps: RequestErrorDeps) {
  /**
   * The person, or null when the lookup fails or hangs: the database may be what
   * broke the request, and the error is then still reported, unnamed.
   */
  async function userOfRequest(headers: RequestErrorArgs[1]['headers']): Promise<ErrorUser | null> {
    const cookie = headers.cookie;
    if (!cookie) return null;
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), deps.timeoutMs);
    });
    try {
      return await Promise.race([deps.getUser(Array.isArray(cookie) ? cookie.join('; ') : cookie), timeout]);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  /** Reports an unhandled server error with the name and email of the person who hit it. */
  return async function reportRequestError(...args: RequestErrorArgs): Promise<void> {
    const [error, request, context] = args;
    const user = await userOfRequest(request.headers);
    const message = JSON.stringify(error instanceof Error ? error.message : String(error));
    const digest = (error as { digest?: string } | null)?.digest;
    deps.log(
      `[Error] ${request.method} ${context.routePath} for ${describeUser(user)}: ${message}${digest ? ` (digest ${digest})` : ''}`,
    );
    deps.capture(user, args);
  };
}

export const reportRequestError = createRequestErrorReport({
  // Looked up from the failed request's own cookies. `headers()` is not available
  // in Next's error hook, and a user remembered on a shared scope could name
  // whoever made some other request.
  getUser: async (cookie) => {
    const session = await auth.api.getSession({ headers: new Headers({ cookie }), query: { disableRefresh: true } });
    return session?.user ?? null;
  },
  log: (line) => console.error(line),
  capture: (user, args) =>
    Sentry.withScope((scope) => {
      scope.setUser(sentryUser(user));
      Sentry.captureRequestError(...args);
    }),
  timeoutMs: LOOKUP_TIMEOUT_MS,
});
