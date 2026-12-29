/** The person behind a request, as the server log and Sentry name them. */
export interface ErrorUser {
  id: string;
  name: string;
  email: string;
}

/** Longer than a healthy session lookup takes, short enough not to keep the person waiting. */
export const LOOKUP_TIMEOUT_MS = 2_000;

/**
 * The person, or null when the lookup fails or hangs: the database may be what
 * broke the request, and naming someone must not hold back their message or the
 * error report.
 */
export async function lookUpUser(getUser: () => Promise<ErrorUser | null>, timeoutMs: number): Promise<ErrorUser | null> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
  });
  try {
    return await Promise.race([getUser(), timeout]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Name and email for a log line. Quoted, so a name cannot start a line of its own. */
export function describeUser(user: ErrorUser | null): string {
  return user ? `${JSON.stringify(user.name)} <${user.email}>` : 'someone not signed in or not found';
}

export function sentryUser(user: ErrorUser | null): { id: string; email: string; username: string } | null {
  return user && { id: user.id, email: user.email, username: user.name };
}
