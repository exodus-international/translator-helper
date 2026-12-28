/**
 * What React puts in place of a server error's message in a production build,
 * minified ("Minified React error #441; visit ...") or not.
 */
const HIDDEN_MESSAGE = /^Minified React error #|omitted in production builds/;

/**
 * The text to show for an error caught in the browser. A message React hid says
 * nothing to the reader, so the caller's own sentence is shown instead.
 */
export function actionErrorMessage(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message : '';
  return message && !HIDDEN_MESSAGE.test(message) ? message : fallback;
}
