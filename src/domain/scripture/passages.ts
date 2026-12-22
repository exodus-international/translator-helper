import type { PassageResult } from '@/domain/bible/bible.types';
import { frontmatterBlock } from '@/lib/frontmatter';
import {
  coverage,
  findCitations,
  findQuotedText,
  normalizeCitation,
  READING_HEADING,
  readingAfter,
  similarity,
  type Reading,
} from './citations';
import { choosePassage, scoreAgainst } from './numbering';
import { isResolved } from './scripture-check';

/**
 * Which of a source's text is Scripture the Bible supplies: the readings and
 * whole quotations the automatic translation swaps for the official text, and
 * the citations it writes the target Bible's way. Pure, so the translation
 * (scripture.service.ts) and the editor's standard translation check agree on
 * what a standard translation never overrides.
 */

// How close the English reading is to the RSV-CE text of its citation. Below
// MIN_SIMILARITY it is shortened or another translation: the full passage goes in,
// with a notice. Below MIN_SAME_PASSAGE it is likely another passage altogether --
// a lectionary psalm numbered differently -- and is left to the model.
export const MIN_SIMILARITY = 0.9;
export const MIN_SAME_PASSAGE = 0.6;
// A quotation is the whole passage when it has this share of the passage's words.
const MIN_WHOLE_QUOTE = 0.95;

/**
 * Whether a quotation is the whole passage, near enough to be replaced by it.
 * Similar is not enough: a quotation that drops a clause still scores high,
 * and filling it would add words the source left out.
 */
export const isWholeQuote = (quote: string, passage: string) =>
  similarity(quote, passage) >= MIN_SIMILARITY && coverage(passage, quote) >= MIN_WHOLE_QUOTE;

const CITATION_LINE = /^<span\b[^>]*>\s*(.+?)\s*<\/span>$/;

/** The whole text is one citation: a citation line before a reading. */
function isCitation(text: string): boolean {
  const [only, ...rest] = findCitations(text);
  return !!only && rest.length === 0 && only.from === 0 && only.to === text.length;
}

/** The readings in a document body, given its `verse_tag`. */
export function findReadings(body: string, verseTag: string | null): Reading[] {
  const lines = body.split('\n');
  const readings: Reading[] = [];
  const headings = lines.flatMap((line, i) => (READING_HEADING.test(line) ? [i] : []));
  // A verse_tag says which reading it is only when there is exactly one.
  if (verseTag && headings.length === 1) {
    const reading = readingAfter(lines, verseTag, headings[0]);
    if (reading) readings.push(reading);
  }
  lines.forEach((line, i) => {
    const citation = line.trim().match(CITATION_LINE)?.[1];
    if (!citation || !isCitation(citation)) return;
    const reading = readingAfter(lines, normalizeCitation(citation), i);
    if (reading) readings.push(reading);
  });
  return readings;
}

export interface TextRange {
  from: number;
  to: number;
}

/** Stands for the day's reading in `findReadings`, whichever passage it is. */
const DAY_READING = 'verse_tag';

/**
 * Where the source holds Scripture the target Bible supplies, as raw offsets.
 * What the Bible has not answered for (still loading, or it could not be read)
 * counts as Scripture: better a standard translation missing from the check
 * than one written over a verse.
 */
export function scriptureRanges(
  source: string,
  {
    passages,
    reading,
  }: {
    /** The source's citations in the target Bible, by citation text; one not in it has no answer. */
    passages: ReadonlyMap<string, PassageResult>;
    /** The passage the day's reading is; null when it is known to be none, undefined when there is no answer. */
    reading: PassageResult | null | undefined;
  },
): TextRange[] {
  const offset = frontmatterBlock(source).length;
  const body = source.slice(offset);
  const ranges: TextRange[] = [];
  const add = (from: number, to: number) => ranges.push({ from: offset + from, to: offset + to });

  /** Whether the Bible supplies `result`, and `text` is that passage as `same` reads it; `withoutText` when it has no English to compare. */
  const supplied = (
    result: PassageResult | null | undefined,
    text: string,
    same: (text: string, passage: string) => boolean,
    withoutText: boolean,
  ) => {
    if (result === undefined) return true;
    const passage = choosePassage(result ?? undefined, scoreAgainst(text), 'source', 'source').passage;
    if (!isResolved(passage)) return false;
    return passage.source?.text ? same(text, passage.source.text) : withoutText;
  };

  const lines = body.split('\n');
  const starts: number[] = [];
  let at = 0;
  for (const line of lines) {
    starts.push(at);
    at += line.length + 1;
  }
  const readings = findReadings(body, DAY_READING).map((found) => ({
    found,
    from: starts[found.start],
    to: starts[found.end - 1] + lines[found.end - 1].length,
  }));
  for (const { found, from, to } of readings) {
    const result = found.citation === DAY_READING ? reading : passages.get(found.citation);
    const samePassage = (text: string, passage: string) => similarity(text, passage) >= MIN_SAME_PASSAGE;
    if (supplied(result, found.text, samePassage, true)) add(from, to);
  }

  for (const citation of findCitations(body)) {
    if (readings.some((r) => citation.from >= r.from && citation.to <= r.to)) continue;
    const result = passages.get(citation.text);
    const quote = findQuotedText(body, citation);
    if (quote?.kind === 'quote' && supplied(result, quote.plain, isWholeQuote, false)) add(quote.from, quote.to);
    if (result === undefined || isResolved(result) || isResolved(result.native)) add(citation.from, citation.to);
  }
  return ranges;
}
