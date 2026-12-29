import * as Sentry from '@sentry/nextjs';
import { isRefusal, refuse, RefusedError, type Refusal } from './action-refusal';
import { describeUser, LOOKUP_TIMEOUT_MS, lookUpUser, sentryUser, type ErrorUser } from './error-user';
import { getCurrentUser } from './session';

/**
 * A refusal is an answer, not a crash, so it never becomes a Sentry issue. This
 * is the record of who was told what: a line in the server log, and an entry in
 * Sentry's logs that can be searched by `user.email`.
 */
export interface RefusalLogDeps {
  getUser: () => Promise<ErrorUser | null>;
  write: (line: string, attributes: Record<string, string>) => void;
  timeoutMs: number;
}

export function createRefusalLog(deps: RefusalLogDeps) {
  /** Never throws: a log that fails must not cost the person the message. */
  async function logRefusal(action: string, message: string): Promise<void> {
    try {
      const user = await lookUpUser(deps.getUser, deps.timeoutMs);
      const { id, email, username } = sentryUser(user) ?? {};
      deps.write(`[Refused] ${action} for ${describeUser(user)}: ${JSON.stringify(message)}`, {
        action,
        ...(id && email && username ? { 'user.id': id, 'user.email': email, 'user.name': username } : {}),
      });
    } catch (error) {
      console.error(`[Refused] ${action}: could not log the refusal`, error);
    }
  }

  /**
   * Runs an action's work, returning a `RefusedError` as a refusal and letting
   * every other error through. Every refusal is logged, thrown or returned.
   */
  async function returnRefusals<Result>(action: string, run: () => Promise<Result>): Promise<Result | Refusal> {
    let result: Result;
    try {
      result = await run();
    } catch (error) {
      if (!(error instanceof RefusedError)) throw error;
      await logRefusal(action, error.logMessage);
      return refuse(error.message);
    }
    if (isRefusal(result)) await logRefusal(action, result.refused.message);
    return result;
  }

  return { logRefusal, returnRefusals };
}

export const { logRefusal, returnRefusals } = createRefusalLog({
  getUser: getCurrentUser,
  write: (line, attributes) => {
    console.warn(line);
    Sentry.logger.warn(line, attributes);
  },
  timeoutMs: LOOKUP_TIMEOUT_MS,
});
