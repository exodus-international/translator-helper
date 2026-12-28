/** The person behind a request, as the server log and Sentry name them. */
export interface ErrorUser {
  id: string;
  name: string;
  email: string;
}

/** Name and email for a log line. Quoted, so a name cannot start a line of its own. */
export function describeUser(user: ErrorUser | null): string {
  return user ? `${JSON.stringify(user.name)} <${user.email}>` : 'someone not signed in or not found';
}

export function sentryUser(user: ErrorUser | null): { id: string; email: string; username: string } | null {
  return user && { id: user.id, email: user.email, username: user.name };
}
