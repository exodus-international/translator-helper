/**
 * An expected "no" from a server action, returned instead of thrown.
 *
 * Most of these come from a page that went stale: someone else applied the
 * suggestion or approved the document after this page loaded, or a retried
 * request arrives after the first one already landed. A thrown error reaches
 * the browser with its message hidden in production builds and lands in
 * Sentry as a crash. A refusal reaches the browser intact, so the client can
 * show the message and reload what it shows.
 */
export interface Refusal<Detail extends object = object> {
  refused: { message: string } & Detail;
}

export function refuse<Detail extends object = object>(message: string, detail?: Detail): Refusal<Detail> {
  return { refused: { message, ...(detail as Detail) } };
}

export function isRefusal(value: unknown): value is Refusal {
  return typeof value === 'object' && value !== null && 'refused' in value;
}

/**
 * An expected "no" thrown from below a server action, with a message written
 * for the person who asked. `returnRefusals` turns it into a `Refusal`;
 * anywhere else it is an ordinary error.
 *
 * `logMessage` is what the log keeps when the message holds something meant only
 * for the reader, such as another person's email.
 */
export class RefusedError extends Error {
  constructor(
    message: string,
    readonly logMessage: string = message,
  ) {
    super(message);
  }
}

/**
 * For a caller that already shows what it catches: a refusal is thrown with its
 * message, and anything else is handed back.
 */
export function throwIfRefused<Result>(result: Result): Exclude<Result, Refusal> {
  if (isRefusal(result)) throw new RefusedError(result.refused.message);
  return result as Exclude<Result, Refusal>;
}
