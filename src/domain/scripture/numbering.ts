import { findQuotedText, headingReadings, isVerseTag, similarity, type Citation } from './citations';

/**
 * Which numbering a citation is written in. English citations are RSV-CE's by
 * convention, but lectionaries number psalms as the Hebrew does, titles
 * counted ("Psalm 51:3-6" is RSV-CE's 51:1-4), and so do the target Bibles. So
 * the Bible reads a citation both ways (`native`, see bible.passages), and when
 * the two are different verses the text quoted with the citation says which
 * one is meant. Pure, so the automatic translation and the Scripture check
 * choose alike.
 */

export interface Readable {
  status: string;
  rendered?: string;
  text?: string;
  verses?: Array<{ text: string }>;
  source?: { text?: string };
  native?: Readable;
}

export type Numbering = 'source' | 'target';

export interface Choice<T extends Readable> {
  passage: T | undefined;
  numbering: Numbering;
  /** Both readings are passages, different ones, and no text said which is meant. */
  ambiguous: boolean;
  /** The reading not chosen, when it is a passage. */
  other?: T;
}

const resolved = (r: Readable | undefined): r is Readable & { rendered: string } =>
  !!r && (r.status === 'ok' || r.status === 'partial') && !!r.rendered;

/** The passage's text in the language of the quotation: the RSV-CE side, or the target's own. */
function sideText(passage: Readable, side: Numbering): string {
  if (side === 'source') return passage.source?.text ?? '';
  return passage.verses?.length ? passage.verses.map((v) => v.text).join(' ') : (passage.text ?? '');
}

/**
 * The reading of a citation to use. `score` says how well the text quoted
 * with the citation matches a passage's text on `side` (null when nothing is
 * quoted); with nothing quoted, `prefer` decides and the choice is ambiguous.
 * A reading the RSV-CE numbering cannot make (no such verse, a chapter with no
 * mapping) leaves the target's own.
 */
export function choosePassage<T extends Readable>(
  result: T | undefined,
  score: ((text: string) => number) | null,
  side: Numbering,
  prefer: Numbering,
): Choice<T> {
  const own = result?.native as T | undefined;
  if (!result || !resolved(own)) return { passage: result, numbering: 'source', ambiguous: false };
  if (!resolved(result)) return { passage: own, numbering: 'target', ambiguous: false };
  if (score) {
    const bySource = score(sideText(result, side));
    const byTarget = score(sideText(own, side));
    if (bySource !== byTarget) {
      return byTarget > bySource
        ? { passage: own, numbering: 'target', ambiguous: false, other: result }
        : { passage: result, numbering: 'source', ambiguous: false, other: own };
    }
  }
  return prefer === 'target'
    ? { passage: own, numbering: 'target', ambiguous: true, other: result }
    : { passage: result, numbering: 'source', ambiguous: true, other: own };
}

/** A score for `choosePassage` from a quotation's plain text. */
export const scoreAgainst = (quoted: string | null | undefined) =>
  quoted ? (text: string) => (text ? similarity(quoted, text) : 0) : null;

/**
 * A score for `choosePassage` from what a document quotes with a citation; for
 * `verse_tag`, the reading under a heading most like the passage. Null when
 * nothing is quoted.
 */
export function quotedScore(text: string, citation: Citation, verseTag: boolean): ((passage: string) => number) | null {
  if (verseTag) {
    const readings = headingReadings(text);
    return readings.length ? (passage) => (passage ? Math.max(...readings.map((q) => similarity(q.plain, passage))) : 0) : null;
  }
  return scoreAgainst(findQuotedText(text, citation)?.plain);
}

/**
 * The passage a source citation is, read as the source's quoted text says: a
 * reading only one numbering can make is that one, quoted or not. The reading
 * not chosen is dropped, so a translation naming it is not taken for the
 * source's. When nothing decides, the result stays as resolved, both readings in it.
 */
export function sourcePassage<T extends Readable>(text: string, citation: Citation, result: T | undefined): T | undefined {
  const score = result?.native ? quotedScore(text, citation, isVerseTag(text, citation)) : null;
  const choice = choosePassage(result, score, 'source', 'source');
  return choice.ambiguous || !choice.passage ? result : { ...choice.passage, native: undefined };
}
