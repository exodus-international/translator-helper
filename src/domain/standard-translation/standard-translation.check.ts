/**
 * The standard translation check: for every standard translation the source
 * uses, whether the translation has it word for word (Used), has a variant of
 * it (Changed: written differently, or the entry was edited after the
 * translation used it), or lacks it (Missing). Pure, so the editor's
 * highlights, its hover card and the document panel's card share one reading
 * of the rules and never disagree.
 *
 * A translation is written line for line against its source (see the header of
 * src/components/editor/align-lines.ts), so each occurrence in the source is
 * looked for on the same lines of the translation, not anywhere in it: the
 * Glory Be on lines 7–8 is checked against lines 7–8. A standard text may take
 * more or fewer lines than the source's: it is then read to where it ends, and
 * what comes below is looked for that many lines further down or up.
 *
 * Linear in the texts but for one native substring search per entry and
 * window, as matching itself does: the editor runs it on every change of
 * documents up to 300,000 characters against dictionaries of 2,000 entries.
 */

import { diffWords, similarity, type DiffPart } from '@/domain/scripture/citations';
import type { TextRange } from '@/domain/scripture/passages';
import type { Edit } from '@/domain/scripture/scripture-check';
import { frontmatterBlock } from '@/lib/frontmatter';
import { renderInLayout, type LayoutNotice } from './layout';
import { findOccurrences, type OccurrenceKind } from './match';
import { stripLayout, toMatchForm, type LayoutOptions } from './match-form';
import type { StandardTranslationMatch } from './standard-translation.repository';
import { termFinder } from './stem';

export type StandardState = 'used' | 'changed' | 'missing';

export interface StandardCheckItem<E> {
  entry: E;
  kind: OccurrenceKind;
  state: StandardState;
  /** The occurrence in the source: raw offsets and 1-based first/last line numbers. */
  source: { from: number; to: number; firstLine: number; lastLine: number };
  /** Where the translation has it (Used, Changed); null when Missing. Raw offsets in the translation. */
  range: { from: number; to: number } | null;
  /** Changed only: a word diff from the translation's text to the standard one. */
  diff: DiffPart[] | null;
  /** Changed only: how many words differ (`changedWords`); 0 otherwise. */
  changedWords: number;
  /**
   * Changed verbatim only, when the occurrence is whole lines of the source:
   * the edit that writes the standard text over the translation's lines in
   * their layout (blockquotes, italics, pause markers), one undo step in the
   * editor. Null otherwise: inside a sentence there is no line layout to keep,
   * and which words of the line are the variant is a guess.
   */
  edit: Edit | null;
  /** What `edit` changes besides the words, such as how many lines the text takes; empty without one. */
  editNotices: LayoutNotice[];
}

/**
 * Below this a translation's lines are some other text, not a variant of the
 * entry: Scripture's threshold for a reading being the passage it cites
 * (`MIN_SAME_PASSAGE` in src/domain/scripture/scripture-check.ts). Lower than
 * AI translation's near-miss threshold, because here the lines are already
 * known to be where the entry belongs: a translator who rewrote a few words, or
 * an entry rewritten since, still has to show as Changed.
 */
const MIN_SAME_TEXT = 0.6;

const WORD = /[\p{L}\p{M}\p{N}]/u;
/** The words `similarity` counts. */
const wordCount = (text: string) => text.match(/\p{L}+/gu)?.length ?? 0;

interface Span {
  from: number;
  to: number;
}

/** Lines `first` to `last` of the translation, read once however many occurrences share them. */
interface Window extends Span {
  key: string;
  text: string;
  /** The source's lines, which say whether a number starting a line is a list's or wording. */
  layout: LayoutOptions;
  form?: { key: string; map: number[] };
  plain?: { text: string; words: number };
  /** The lines read once for terms: every term entry looks in them. */
  terms?: ReturnType<typeof termFinder>;
}

/** What the check keeps per entry as it walks the source in order. */
interface EntryState {
  key: string;
  words: number;
  /**
   * Where the translation's last Used occurrence of the entry ended: the next
   * occurrence is looked for after it, so two in the source need two in the
   * translation. Occurrences come in source order, so windows only move down.
   */
  claimedTo: number;
  /** A search from this window and key index found nothing; it would find nothing again. */
  exhausted: string | null;
  /** The term's occurrences in each window, found once. */
  terms: Map<string, Span[]>;
}

/** The start offset of each line of `text`. */
function lineStarts(text: string): number[] {
  const starts = [0];
  for (let at = text.indexOf('\n'); at !== -1; at = text.indexOf('\n', at + 1)) starts.push(at + 1);
  return starts;
}

/** What the check asks of a text's lines, by 1-based line number. */
interface LineMap {
  starts: number[];
  /** The last line of the paragraph the line is in; the line itself when it is blank. */
  paragraphEnd: Int32Array;
  /** The first line with wording at or after the line; 0 when there is none. */
  nextWording: Int32Array;
}

/** Nothing on it but blockquote markers. */
const BLANK_LINE = /^[\s>]*$/;

function readLineMap(text: string, starts: number[]): LineMap {
  const count = starts.length;
  const paragraphEnd = new Int32Array(count + 2);
  const nextWording = new Int32Array(count + 2);
  for (let line = count; line >= 1; line--) {
    const blank = BLANK_LINE.test(text.slice(starts[line - 1], line < count ? starts[line] - 1 : text.length));
    paragraphEnd[line] = !blank && nextWording[line + 1] === line + 1 ? paragraphEnd[line + 1] : line;
    nextWording[line] = blank ? nextWording[line + 1] : line;
  }
  return { starts, paragraphEnd, nextWording };
}

/** How many lines `target` takes when written over the source's `lines`, as AI translation writes it. */
function writtenLines(lines: string, target: string): number {
  if (!lines.includes('\n')) return 1;
  return renderInLayout(lines, target).text.split('\n').length;
}

/** The 1-based line holding `offset`. */
function lineOf(starts: number[], offset: number): number {
  let low = 0;
  let high = starts.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (starts[mid] <= offset) low = mid + 1;
    else high = mid;
  }
  return low;
}

/** The first of `length` sorted values, read by `at`, that is at least `target`; `length` when none is. */
function lowerBound(length: number, target: number, at: (i: number) => number): number {
  let low = 0;
  let high = length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (at(mid) < target) low = mid + 1;
    else high = mid;
  }
  return low;
}

/** A match `[from, to)` in a match-form key with no word running on at either end: "amen" is not in "amens". */
function onWordBoundaries(key: string, from: number, to: number): boolean {
  const before = from > 1 && /[\uDC00-\uDFFF]/.test(key[from - 1]) ? key.slice(from - 2, from) : key[from - 1];
  const after = key.codePointAt(to);
  const wordBefore = before !== undefined && WORD.test(before);
  return !wordBefore && !(after !== undefined && WORD.test(String.fromCodePoint(after)));
}

/**
 * Every occurrence in the source of the `entries` (the general entries and
 * the document's project's, as AI translation gets them), each checked
 * against the same lines of the translation; sorted by source position, one
 * item per occurrence. The frontmatter of either text is never looked at, nor
 * is Scripture the Bible supplies: a standard translation never overrides it.
 */
export function buildStandardCheck<E extends StandardTranslationMatch>({
  source,
  translation,
  entries,
  scripture = [],
}: {
  source: string;
  translation: string;
  entries: readonly E[];
  /** Where the source holds Scripture the Bible supplies, as `scriptureRanges` finds it. */
  scripture?: readonly TextRange[];
}): StandardCheckItem<E>[] {
  const sourceOffset = frontmatterBlock(source).length;
  const sourceBody = source.slice(sourceOffset);
  const occurrences = findOccurrences(
    sourceBody,
    entries,
    scripture.map(({ from, to }) => ({ from: from - sourceOffset, to: to - sourceOffset })),
  );
  if (occurrences.length === 0) return [];

  const sourceLines = lineStarts(source);
  const translationLines = lineStarts(translation);
  const inSource = readLineMap(source, sourceLines);
  const inTranslation = readLineMap(translation, translationLines);
  const translationFrontmatter = frontmatterBlock(translation).length;
  // The first line after the closing `---`.
  const firstBodyLine = translationFrontmatter ? lineOf(translationLines, translationFrontmatter - 1) + 1 : 1;
  const lineEnd = (line: number) =>
    line < translationLines.length ? translationLines[line] - 1 : translation.length;

  const windows = new Map<string, Window>();
  const windowOf = (first: number, last: number, sourceFirst: number, sourceLast: number): Window => {
    const key = `${first}-${last}`;
    let window = windows.get(key);
    if (!window) {
      const from = translationLines[first - 1];
      const to = lineEnd(last);
      const sourceTo = sourceLast < sourceLines.length ? sourceLines[sourceLast] - 1 : source.length;
      const layout = { translationOf: source.slice(sourceLines[sourceFirst - 1], sourceTo) };
      window = { key, from, to, text: translation.slice(from, to), layout };
      windows.set(key, window);
    }
    return window;
  };

  const states = new Map<E, EntryState>();
  const stateOf = (entry: E): EntryState => {
    let state = states.get(entry);
    if (!state) {
      state = {
        // The entry holds wording only: a number it starts with is an ordinal.
        key: toMatchForm(entry.targetText, { translationOf: '' }).key,
        words: wordCount(entry.targetText),
        claimedTo: 0,
        exhausted: null,
        terms: new Map(),
      };
      states.set(entry, state);
    }
    return state;
  };

  /** How many lines further down the translation is than the source, below the texts checked so far. */
  let shift = 0;

  /**
   * The lines the text may end on, starting on `first`: as many as the
   * source's; as many as the entry takes when written there; as many as it has
   * itself (a translator may set a prayer in its stanzas); or as many as leave
   * its paragraph the lines the source's has after it (an entry rewritten
   * since, whose old text had another count).
   */
  const lastLinesOf = (first: number, sourceFirst: number, sourceLast: number, counts: number[]): number[] => {
    const ends = [sourceLast + shift, ...counts.map((count) => first + count - 1)];
    if (inSource.paragraphEnd[sourceFirst] >= sourceLast) {
      ends.push(inTranslation.paragraphEnd[first] - (inSource.paragraphEnd[sourceLast] - sourceLast));
    }
    return [...new Set(ends.map((end) => Math.min(end, translationLines.length)))].filter((end) => end >= first);
  };

  /** The text at `sourceLast` in the source ends on `last` in the translation: what is below follows from there. */
  const settle = (sourceLast: number, last: number) => {
    const moved = last - sourceLast;
    const below = inSource.nextWording[sourceLast + 1];
    const wordingAt = (line: number) => line >= 1 && inTranslation.nextWording[line] === line;
    // Blank lines may make up for the difference, and then nothing below has moved.
    if (!below || wordingAt(below + moved) || !wordingAt(below + shift)) shift = moved;
  };

  return occurrences.map(({ entry, kind, from, to, lines }) => {
    const firstLine = lineOf(sourceLines, sourceOffset + from);
    const lastLine = lineOf(sourceLines, sourceOffset + to - 1);
    const item: StandardCheckItem<E> = {
      entry,
      kind,
      state: 'missing',
      source: { from: sourceOffset + from, to: sourceOffset + to, firstLine, lastLine },
      range: null,
      diff: null,
      changedWords: 0,
      edit: null,
      editNotices: [],
    };
    // A translation shorter than the source has fewer of the lines: what is left of them is checked.
    const first = Math.max(firstLine + shift, firstBodyLine);
    const last = Math.min(lastLine + shift, translationLines.length);
    if (first > last) return item;

    const window = windowOf(first, last, firstLine, lastLine);
    const state = stateOf(entry);
    if (kind === 'term' || !lines) {
      const found = kind === 'term' ? findTerm(window, entry, state) : findVerbatim(window, state);
      if (found) {
        state.claimedTo = found.to;
        return { ...item, state: 'used', range: found };
      }
      return kind === 'term' ? item : (changed(item, [window], state, false)?.item ?? item);
    }

    const written = writtenLines(sourceBody.slice(lines.from, lines.to), entry.targetText);
    const ends = lastLinesOf(first, firstLine, lastLine, [written, entry.targetText.split('\n').length]);
    let found = findVerbatim(window, state);
    const furthest = Math.max(...ends);
    if (!found && furthest > last) {
      // It still has to start on the source's lines; further down it is another occurrence.
      const longer = findVerbatim(windowOf(first, furthest, firstLine, lastLine), state);
      if (longer && longer.from < window.to) found = longer;
    }
    if (found) {
      state.claimedTo = found.to;
      settle(lastLine, lineOf(translationLines, found.to - 1));
      return { ...item, state: 'used', range: found };
    }
    const windows = ends.map((end) => {
      // The blank line that sets the text off from what follows isn't part of it.
      let trimmed = end;
      while (
        trimmed > first &&
        inTranslation.nextWording[trimmed] !== trimmed &&
        (trimmed === translationLines.length || inTranslation.nextWording[trimmed + 1] === trimmed + 1)
      ) {
        trimmed--;
      }
      return windowOf(first, trimmed, firstLine, lastLine);
    });
    const variant = changed(item, windows, state, true);
    if (!variant) return item;
    settle(lastLine, lineOf(translationLines, variant.window.to));
    return variant.item;
  });
}

/** The entry's wording on the window's lines, in the simplified form, after the last one claimed. */
function findVerbatim(window: Window, state: EntryState): Span | null {
  if (!state.key) return null;
  window.form ??= toMatchForm(window.text, window.layout);
  const { key, map } = window.form;
  const start = lowerBound(key.length, state.claimedTo - window.from, (i) => map[i]);
  const attempt = `${window.key}@${start}`;
  if (state.exhausted === attempt) return null;
  for (let at = key.indexOf(state.key, start); at !== -1; at = key.indexOf(state.key, at + 1)) {
    const end = at + state.key.length;
    if (onWordBoundaries(key, at, end)) return { from: window.from + map[at], to: window.from + map[end - 1] + 1 };
  }
  state.exhausted = attempt;
  return null;
}

/** The term in any grammatical form on the window's lines, after the last one claimed. */
function findTerm<E extends StandardTranslationMatch>(window: Window, entry: E, state: EntryState): Span | null {
  let spans = state.terms.get(window.key);
  if (!spans) {
    window.terms ??= termFinder(window.text);
    spans = window.terms(entry.targetText).map((span) => ({
      from: window.from + span.from,
      to: window.from + span.to,
    }));
    state.terms.set(window.key, spans);
  }
  const at = lowerBound(spans.length, state.claimedTo, (i) => spans[i].from);
  return spans[at] ?? null;
}

/** How like the entry's wording the window's is; 0 when it can't reach MIN_SAME_TEXT. */
function likeness(window: Window, target: string, targetWords: number): number {
  window.plain ??= (() => {
    const { text } = stripLayout(window.text, window.layout);
    return { text, words: wordCount(text) };
  })();
  const { text, words } = window.plain;
  // A Dice coefficient can't reach the threshold when the word counts are too
  // far apart, so a long line is ruled out by its count before its words are compared.
  const bound = (2 * Math.min(words, targetWords)) / (words + targetWords || 1);
  return bound < MIN_SAME_TEXT ? 0 : similarity(text, target);
}

/**
 * The item as Changed in the window whose wording is most like the entry's,
 * the first of equals; null when none is similar enough.
 */
function changed<E extends StandardTranslationMatch>(
  item: StandardCheckItem<E>,
  windows: Window[],
  state: EntryState,
  wholeLines: boolean,
): { item: StandardCheckItem<E>; window: Window } | null {
  let window = windows[0];
  let best = 0;
  for (const candidate of windows) {
    const score = likeness(candidate, item.entry.targetText, state.words);
    if (score > best) {
      window = candidate;
      best = score;
    }
  }
  if (best < MIN_SAME_TEXT) return null;

  const { text } = window.plain!;
  window.form ??= toMatchForm(window.text, window.layout);
  const { key, map } = window.form;
  const written = wholeLines ? renderInLayout(window.text, item.entry.targetText, window.layout) : null;
  const edit: Edit | null = written && {
    from: window.from,
    to: window.to,
    insert: written.text,
    expected: window.text,
  };
  return {
    item: {
      ...item,
      state: 'changed',
      range: { from: window.from + map[0], to: window.from + map[key.length - 1] + 1 },
      diff: diffWords(text, item.entry.targetText),
      changedWords: changedWords(text, item.entry.targetText),
      edit,
      editNotices: written?.notices ?? [],
    },
    window,
  };
}

/** How many words differ: a word replaced by another counts once. */
export function changedWords(current: string, official: string): number {
  let changed = 0;
  let deleted = 0;
  let inserted = 0;
  const flush = () => {
    changed += Math.max(deleted, inserted);
    deleted = 0;
    inserted = 0;
  };
  for (const part of diffWords(current, official)) {
    const count = part.text.split(' ').length;
    if (part.type === 'equal') flush();
    else if (part.type === 'delete') deleted += count;
    else inserted += count;
  }
  flush();
  return changed;
}
