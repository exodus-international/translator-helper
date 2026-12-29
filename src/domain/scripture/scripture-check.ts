import type { PassageResult, PassageStatus } from '@/domain/bible/bible.types';
import {
  citationKey,
  coverage,
  diffWords,
  findQuotedText,
  formatInlineQuote,
  formatReading,
  headingReadings,
  isVerseTag,
  sameText,
  similarity,
  verseTagLine,
  type Citation,
  type DiffPart,
  type QuotedText,
} from './citations';
import { choosePassage, quotedScore } from './numbering';

/**
 * The Scripture check: every citation in a translation, what the target Bible
 * calls it and says there, and how the translation's quoted text compares.
 * Pure, so the panel and its tests share one reading of the rules.
 *
 * A citation in English notation is RSV-CE numbering by convention, so its
 * target form is safe to write in, unless the target's own numbering names
 * other verses and no quoted text says which is meant. One already in the
 * target's notation may use either numbering: it is trusted when the source
 * cites a passage the target renders exactly so, and otherwise flagged for a
 * person rather than renumbered -- a silently wrong verse is worse than a
 * flagged one.
 */

/** Statuses meaning the match is not a Bible reference at all ("At 5:30"). */
export const NOT_A_REFERENCE: ReadonlySet<PassageStatus> = new Set(['unparseable', 'unknown_book']);

export const isResolved = (r: PassageResult | undefined): r is PassageResult & { rendered: string } =>
  !!r && (r.status === 'ok' || r.status === 'partial') && !!r.rendered;

/** The resolver's statuses in a translator's words. */
export const STATUS_LABEL: Record<PassageStatus, string> = {
  ok: 'Found',
  partial: 'Partly found',
  unparseable: 'Not a reference',
  unknown_book: 'Unknown book',
  unknown_language: 'No Bible for this language',
  book_not_in_translation: 'Book not in this Bible',
  versification_unmapped: 'Numbering not mapped yet',
  out_of_range: 'Verse out of range',
};

export type NotationState =
  /** Written as the target Bible writes it. */
  | 'official'
  /** English notation with a target form to use instead. */
  | 'fixable'
  /** Target notation, but the RSV-CE reading of its numbers renders differently. */
  | 'check-numbering'
  /** The Bible could not supply it (out of range, not mapped, …). */
  | 'unresolved'
  /** `verse_tag` is empty; the source's reading says what it should be. */
  | 'missing-tag'
  /** `verse_tag` names other verses than the source's `verse_tag`. */
  | 'other-tag';

export interface QuoteCheck extends QuotedText {
  similarity: number;
  /** The quotation is the official text, word for word. */
  matches: boolean;
  /**
   * The quotation is not like the passage, nor a few of its words: another
   * passage, or the citation is wrong. Its text is never offered to replace it.
   */
  otherPassage: boolean;
  /** From the quotation to the official text; empty when it matches. */
  diff: DiffPart[];
  /** What replaces the quotation's range to make it official. */
  replacement: string;
}

export interface CheckItem {
  id: string;
  citation: Citation;
  /** 1-based line of the citation. */
  line: number;
  status: PassageStatus;
  rendered?: string;
  verses: string[];
  officialText?: string;
  notes: string[];
  notation: NotationState;
  quote: QuoteCheck | null;
  /** For `missing-tag`: the edit that writes the `verse_tag`. */
  fix?: Edit;
}

export interface CheckInput {
  text: string;
  citations: Citation[];
  /** Resolver results in the target language, by citation text. */
  results: ReadonlyMap<string, PassageResult>;
  /** The source's resolved citations, by `citationKey` of their target rendering. */
  sourceRendered?: ReadonlyMap<string, PassageResult>;
  /** The source's `verse_tag` passage in the target Bible, which the translation's `verse_tag` should name. */
  sourceTag?: PassageResult | null;
}

/** The chapter and verses of a citation, without its book: "Matej 4,19" and "Mt 4,19" are both "4,19". */
const numbersOf = (citation: string) => citationKey(citation).replace(/^\d?\p{L}+/u, '');

/**
 * Read with RSV-CE numbering, a target-notation citation came back with the
 * numbers it was written with, so only its book name differs: whichever
 * numbering the translator meant, the verses are the same.
 */
const sameNumbers = (written: string, rendered: string | undefined) =>
  Boolean(rendered) && numbersOf(written) === numbersOf(rendered!);

const verseIds = (r: PassageResult | undefined) =>
  isResolved(r) && r.verses?.length ? r.verses.map((v) => v.id).sort().join(' ') : null;

/**
 * A translation's `verse_tag` against the source's: null when it is the
 * source's (as written, or the same verses in either numbering), 'same' when
 * it names the source's verses another way, 'other' when other verses. A tag
 * an automatic translation renumbered ("Mt 9,5-8.35-38; 10,1" for "Matthew
 * 9:35-10:1, 5a, 6-8") resolves as written, so only the source shows it wrong.
 */
function againstSourceTag(written: string, own: PassageResult | undefined, tag: PassageResult): 'same' | 'other' | null {
  if (citationKey(tag.tag ?? tag.rendered!) === citationKey(written)) return null;
  const ids = verseIds(own);
  if (ids && ids === verseIds(tag.native)) return null;
  return ids && ids === verseIds(tag) ? 'same' : 'other';
}

/**
 * The reading of a citation the RSV-CE numbering and the Bible's own read as
 * different verses: the one its quoted text is. With nothing quoted it stays
 * RSV-CE's, as English citations are by convention, and a note names the other.
 */
function chooseOwn(text: string, citation: Citation, verseTag: boolean, own: PassageResult | undefined) {
  if (!own?.native) return { passage: own, notes: [], ambiguous: false };
  const choice = choosePassage(own, quotedScore(text, citation, verseTag), 'target', 'source');
  if (!choice.ambiguous) return { passage: choice.passage, notes: [], ambiguous: false };
  return {
    passage: own,
    notes: isResolved(choice.other) ? [`In the Bible's own numbering it is ${choice.other.rendered}.`] : [],
    ambiguous: true,
  };
}

export function buildCheckItems({ text, citations, results, sourceRendered, sourceTag }: CheckInput): CheckItem[] {
  const items: CheckItem[] = [];
  let line = 1;
  let counted = 0;
  for (const citation of citations) {
    for (let i = counted; i < citation.from; i++) if (text.charCodeAt(i) === 10) line++;
    counted = citation.from;

    const key = citationKey(citation.text);
    const verseTag = isVerseTag(text, citation);
    const { passage: own, notes: numbering, ambiguous } = chooseOwn(text, citation, verseTag, results.get(citation.text));
    const tag = verseTag && isResolved(sourceTag ?? undefined) ? sourceTag! : undefined;
    const versus = tag ? againstSourceTag(citation.text, own, tag) : null;
    const fromSource = versus ? tag : citation.notation === 'target' ? sourceRendered?.get(key) : undefined;
    const passage = fromSource ?? own;
    if (!passage || (!fromSource && NOT_A_REFERENCE.has(passage.status))) continue;

    // A `verse_tag` is written as the language writes tags ("Matúš 4,18-22"), where that differs.
    const rendered = passage.rendered && verseTag ? (passage.tag ?? passage.rendered) : passage.rendered;
    let notation: NotationState;
    if (versus === 'other') notation = 'other-tag';
    else if (!isResolved(passage)) notation = 'unresolved';
    else if (citationKey(rendered!) === key) notation = 'official';
    // Two readings and nothing quoted to say which: a person chooses, whatever the notation.
    else if (ambiguous && !fromSource) notation = 'check-numbering';
    // The source's passage, written as a citation where a tag was wanted or the reverse.
    else if (fromSource || citation.notation === 'english' || sameNumbers(citation.text, rendered)) notation = 'fixable';
    else notation = 'check-numbering';

    const verses = isResolved(passage) ? (passage.verses ?? []).map((v) => v.text) : [];
    const officialText = verses.length ? verses.join(' ') : passage.text;
    items.push({
      id: `${citation.from}:${citation.text}`,
      citation,
      line,
      status: passage.status,
      rendered,
      verses,
      officialText,
      notes: [...(passage.notes ?? []), ...(passage === own ? numbering : [])],
      notation,
      // Under an uncertain numbering the official text may be the wrong verses,
      // so it is shown but never offered as a replacement.
      quote: verses.length && notation !== 'check-numbering' ? checkQuote(text, citation, verses) : null,
    });
  }
  return items;
}

/**
 * The day's reading in a translation whose `verse_tag` is empty, checked
 * against the passage the source's reading is: the source's `verse_tag`, or
 * the passage its reading's text was found as. A citation is what the check
 * starts from, so without this a hand-made translation of a day with no
 * `verse_tag` had its reading checked by nothing. Null when the translation
 * has a `verse_tag` (its own citation is checked then), has no frontmatter,
 * or its Bible cannot supply the passage.
 */
export function missingVerseTagItem(text: string, reading: PassageResult | null | undefined): CheckItem | null {
  const passage = reading ?? undefined;
  if (!isResolved(passage)) return null;
  const slot = verseTagLine(text);
  if (!slot || slot.value) return null;
  const quoteMark = /^verse_tag:[ \t]*(["'])/.exec(slot.line)?.[1] ?? '';
  const tag = passage.tag ?? passage.rendered;
  const written = `verse_tag: ${quoteMark}${tag}${quoteMark}`;
  const citation: Citation = { text: 'verse_tag', raw: slot.line, from: slot.from, to: slot.to, notation: 'target' };
  const verses = (passage.verses ?? []).map((v) => v.text);
  let line = 1;
  for (let i = 0; i < slot.from; i++) if (text.charCodeAt(i) === 10) line++;
  return {
    id: `${slot.from}:verse_tag`,
    citation,
    line,
    status: passage.status,
    rendered: tag,
    verses,
    officialText: verses.length ? verses.join(' ') : passage.text,
    notes: passage.notes ?? [],
    notation: 'missing-tag',
    quote: verses.length ? checkQuote(text, citation, verses, true) : null,
    fix: { from: slot.from, to: slot.to, insert: slot.line ? written : `${written}\n`, expected: slot.line },
  };
}

/** Below this a reading under a heading is some other text, not the `verse_tag` passage. */
const MIN_SAME_PASSAGE = 0.6;
/** A quotation this much of whose words are in the passage quotes part of it. */
const MIN_QUOTED_SHARE = 0.9;

/**
 * The text a citation quotes. For `verse_tag`, the day's main reading: the
 * reading under a heading that is most like the passage, or the only one,
 * like it or not, so a reading from another passage is flagged.
 */
function quotedFor(text: string, citation: Citation, official: string, verseTag: boolean): QuotedText | null {
  if (!verseTag) return findQuotedText(text, citation);
  const readings = headingReadings(text);
  if (readings.length === 1) return readings[0]!;
  let best: { quote: QuotedText; score: number } | null = null;
  for (const quote of readings) {
    const score = similarity(quote.plain, official);
    if (score >= MIN_SAME_PASSAGE && (!best || score > best.score)) best = { quote, score };
  }
  return best?.quote ?? null;
}

function checkQuote(
  text: string,
  citation: Citation,
  verses: string[],
  verseTag = isVerseTag(text, citation),
): QuoteCheck | null {
  const official = verses.map((v) => v.replace(/\s+/g, ' ').trim()).join(' ');
  const quote = quotedFor(text, citation, official, verseTag);
  if (!quote) return null;
  const matches = sameText(quote.plain, official);
  const likeness = similarity(quote.plain, official);
  return {
    ...quote,
    similarity: likeness,
    matches,
    otherPassage: !matches && likeness < MIN_SAME_PASSAGE && coverage(quote.plain, official) < MIN_QUOTED_SHARE,
    diff: matches ? [] : diffWords(quote.plain, official),
    replacement: quote.kind === 'reading' ? formatReading(verses, quote.layout) : formatInlineQuote(verses),
  };
}

export interface Edit {
  from: number;
  to: number;
  insert: string;
  /** The text the edit expects to replace, to re-find it if the document moved. */
  expected: string;
}

/**
 * Edits applied to a string, back to front so earlier offsets hold, for when
 * there is no editor to make them in. An edit whose text has changed since is
 * skipped. Shared by the Scripture and standard translation cards.
 */
export function applyToText(text: string, edits: Edit[]): { text: string; applied: number } {
  let out = text;
  let applied = 0;
  for (const edit of [...edits].sort((a, b) => b.from - a.from)) {
    if (out.slice(edit.from, edit.to) !== edit.expected) continue;
    out = out.slice(0, edit.from) + edit.insert + out.slice(edit.to);
    applied++;
  }
  return { text: out, applied };
}

export const notationEdit = (item: CheckItem): Edit | null =>
  item.notation === 'missing-tag'
    ? (item.fix ?? null)
    : item.rendered && item.notation !== 'official' && item.notation !== 'unresolved'
    ? { from: item.citation.from, to: item.citation.to, insert: item.rendered, expected: item.citation.raw }
    : null;

export const quoteEdit = (item: CheckItem): Edit | null =>
  item.quote && !item.quote.matches && !item.quote.otherPassage
    ? { from: item.quote.from, to: item.quote.to, insert: item.quote.replacement, expected: item.quote.raw }
    : null;

/** Every notation that is safe to fix unasked: English citations only. */
export const fixAllNotationEdits = (items: CheckItem[]): Edit[] =>
  items.flatMap((item) => (item.notation === 'fixable' ? [notationEdit(item)!] : []));

/** Whether an item asks for anything. */
export const needsAttention = (item: CheckItem) =>
  item.notation !== 'official' || (item.quote !== null && !item.quote.matches);

export interface SourceOnly {
  ref: string;
  rendered: string;
}

/**
 * Passages the source cites that the translation cites nowhere, neither as the
 * target writes them nor as the source does.
 */
export function sourceOnlyCitations(source: ReadonlyMap<string, PassageResult>, items: CheckItem[]): SourceOnly[] {
  const present = new Set<string>();
  for (const item of items) {
    present.add(citationKey(item.citation.text));
    if (item.rendered) present.add(citationKey(item.rendered));
  }
  const out: SourceOnly[] = [];
  const seen = new Set<string>();
  for (const [ref, result] of source) {
    if (!isResolved(result)) continue;
    const key = citationKey(result.rendered);
    if (seen.has(key) || present.has(key) || present.has(citationKey(ref))) continue;
    seen.add(key);
    out.push({ ref, rendered: result.rendered });
  }
  return out;
}
