/**
 * The standard translation check: for every standard translation the source
 * uses, whether the translation has it word for word (Used), has a variant of
 * it (Changed: written differently, or the entry was edited after the
 * translation used it), or lacks it (Missing). Pure, so the editor's
 * highlights, its hover card and the document panel's card share one reading
 * of the rules and never disagree.
 *
 * Each occurrence in the source is looked for on the lines of the translation
 * that translate its lines (`pairLines`), not anywhere in it: the Glory Be on
 * lines 7–8 is checked against lines 9–10 where the translation has a paragraph
 * more above it. A standard text may take more or fewer lines than the
 * source's: it is then read to where it ends.
 *
 * Linear in the texts but for one native substring search per entry and
 * window, as matching itself does: the editor runs it on every change of
 * documents up to 300,000 characters against dictionaries of 2,000 entries.
 */

import { diffWords, similarity, type DiffPart } from '@/domain/scripture/citations';
import type { TextRange } from '@/domain/scripture/passages';
import type { Edit } from '@/domain/scripture/scripture-check';
import { frontmatterBlock } from '@/lib/frontmatter';
import { pairLines, type ExpectedWords } from '@/lib/pair-lines';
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
  /** The 1-based lines `range` is on; null without one. */
  lines: { first: number; last: number } | null;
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

/** Stands for the source of a line that has none: wording, so a number the line starts with is too. */
const UNPAIRED = '…';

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
  /** The windows and key indexes a search from found nothing; it would find nothing again. */
  exhausted: Set<string>;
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
  /** The last line of the paragraph the line is in; the line itself when it is blank. */
  paragraphEnd: Int32Array;
  /** Nothing on it but blockquote markers, by line. */
  blank: Uint8Array;
}

const BLANK_LINE = /^[\s>]*$/;

function readLineMap(text: string, starts: number[]): LineMap {
  const count = starts.length;
  const paragraphEnd = new Int32Array(count + 2);
  const blank = new Uint8Array(count + 2);
  for (let line = count; line >= 1; line--) {
    blank[line] = Number(BLANK_LINE.test(text.slice(starts[line - 1], line < count ? starts[line] - 1 : text.length)));
    paragraphEnd[line] = line < count && !blank[line] && !blank[line + 1] ? paragraphEnd[line + 1] : line;
  }
  return { paragraphEnd, blank };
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
 * against the lines that translate it; sorted by source position, one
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
  const places = occurrences.map((occurrence) => ({
    ...occurrence,
    firstLine: lineOf(sourceLines, sourceOffset + occurrence.from),
    lastLine: lineOf(sourceLines, sourceOffset + occurrence.to - 1),
  }));
  const pairs = pairLines(source, translation, expectedWords(places));
  const lineEnd = (line: number) =>
    line < translationLines.length ? translationLines[line] - 1 : translation.length;

  const windows = new Map<string, Window>();
  const windowOf = (first: number, last: number): Window => {
    const key = `${first}-${last}`;
    let window = windows.get(key);
    if (!window) {
      const from = translationLines[first - 1];
      const to = lineEnd(last);
      window = { key, from, to, text: translation.slice(from, to), layout: { translationOf: sourceOf(first, last) } };
      windows.set(key, window);
    }
    return window;
  };
  /** The source of the translation's lines, one for each that isn't blank, as the layout is read by. */
  const sourceOf = (first: number, last: number): string => {
    const lines: string[] = [];
    for (let line = first; line <= last; line++) {
      if (inTranslation.blank[line]) continue;
      const pair = pairs.toSource[line];
      lines.push(pair ? source.slice(sourceLines[pair - 1], sourceLines[pair] ?? source.length).trimEnd() : UNPAIRED);
    }
    return lines.join('\n');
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
        exhausted: new Set(),
        terms: new Map(),
      };
      states.set(entry, state);
    }
    return state;
  };

  /**
   * The lines the text may end on, starting on `first`: as many as the
   * source's; as many as the entry takes when written there; as many as it has
   * itself (a translator may set a prayer in its stanzas); as many as leave
   * its paragraph the lines the source's has after it (an entry rewritten
   * since, whose old text had another count); or all there are for it.
   */
  const lastLinesOf = (first: number, end: number, sourceFirst: number, sourceLast: number, counts: number[]) => {
    const ends = [first + sourceLast - sourceFirst, ...counts.map((count) => first + count - 1)];
    if (inSource.paragraphEnd[sourceFirst] >= sourceLast) {
      ends.push(inTranslation.paragraphEnd[first] - (inSource.paragraphEnd[sourceLast] - sourceLast));
    }
    ends.push(pairs.toTranslation[sourceLast], end);
    return [...new Set(ends.map((line) => Math.min(line, translationLines.length)))].filter((line) => line >= first);
  };

  /** The translation's lines a standard text takes whole: they are no variant of another. */
  const taken = new Uint8Array(translationLines.length + 1);
  /** What isn't used as written, read once every text that is has its lines. */
  const readVariant: (() => StandardCheckItem<E>)[] = [];

  const items = places.map(({ entry, kind, from, to, lines, firstLine, lastLine }, index) => {
    const item: StandardCheckItem<E> = {
      entry,
      kind,
      state: 'missing',
      source: { from: sourceOffset + from, to: sourceOffset + to, firstLine, lastLine },
      range: null,
      lines: null,
      diff: null,
      changedWords: 0,
      edit: null,
      editNotices: [],
    };
    const within = pairs.between(firstLine, lastLine);
    if (!within) return item;
    const located = (found: StandardCheckItem<E>): StandardCheckItem<E> =>
      found.range
        ? {
            ...found,
            lines: {
              first: lineOf(translationLines, found.range.from),
              last: lineOf(translationLines, found.range.to - 1),
            },
          }
        : found;

    const state = stateOf(entry);
    const used = (found: Span) => {
      state.claimedTo = found.to;
      return located({ ...item, state: 'used', range: found });
    };
    const first = pairs.toTranslation[firstLine] || within.first;
    const last = Math.max(first, pairs.toTranslation[lastLine] || within.last);
    if (kind === 'term' || !lines) {
      // On the lines paired with it, or else on those around them that no other source line has.
      const windows = [windowOf(first, last), windowOf(Math.min(first, within.first), Math.max(last, within.last))];
      for (const window of windows) {
        const found = kind === 'term' ? findTerm(window, entry, state) : findVerbatim(window, state);
        if (found) return used(found);
      }
      if (kind === 'verbatim') readVariant[index] = () => located(changed(item, windows, state, false) ?? item);
      return item;
    }

    const counts = [
      writtenLines(sourceBody.slice(lines.from, lines.to), entry.targetText),
      entry.targetText.split('\n').length,
    ];
    const spans = [...new Set([first, within.first])].flatMap((start) =>
      lastLinesOf(start, within.last, firstLine, lastLine, counts).map((end) => ({ start, end })),
    );
    const found = findVerbatim(windowOf(within.first, Math.max(...spans.map(({ end }) => end))), state);
    // It has to start on the lines there are for it; further down it is another occurrence.
    if (found && found.from < lineEnd(within.last)) {
      const item = used(found);
      taken.fill(1, item.lines!.first, item.lines!.last + 1);
      return item;
    }

    const windows = spans.map(({ start, end }) => {
      // The blank line that sets the text off from what follows isn't part of it.
      let trimmed = end;
      while (trimmed > start && inTranslation.blank[trimmed]) trimmed--;
      return { start, end: trimmed };
    });
    readVariant[index] = () => {
      const free = windows.filter(({ start, end }) => !taken.subarray(start, end + 1).includes(1));
      return located(changed(item, free.map(({ start, end }) => windowOf(start, end)), state, true) ?? item);
    };
    return item;
  });
  return items.map((item, index) => readVariant[index]?.() ?? item);
}

/** The most wordings a source line is lined up by. */
const MAX_EXPECTED = 8;

/** The standard wording each source line should bring to its translation, spread over the lines an occurrence takes. */
function expectedWords(
  places: readonly { entry: { targetText: string }; kind: OccurrenceKind; firstLine: number; lastLine: number }[],
): Map<number, ExpectedWords[]> {
  const expected = new Map<number, ExpectedWords[]>();
  for (const { entry, kind, firstLine, lastLine } of places) {
    const words = entry.targetText.split(/\s+/);
    const count = lastLine - firstLine + 1;
    for (let i = 0; i < count; i++) {
      const line = firstLine + i;
      // Only so much of a line is read; one full of occurrences needn't list them all.
      const held = expected.get(line) ?? [];
      if (held.length >= MAX_EXPECTED) continue;
      const share = words.slice(Math.floor((i * words.length) / count), Math.floor(((i + 1) * words.length) / count));
      held.push({ text: share.join(' '), verbatim: kind === 'verbatim' });
      expected.set(line, held);
    }
  }
  return expected;
}

/** The entry's wording on the window's lines, in the simplified form, after the last one claimed. */
function findVerbatim(window: Window, state: EntryState): Span | null {
  if (!state.key) return null;
  window.form ??= toMatchForm(window.text, window.layout);
  const { key, map } = window.form;
  const start = lowerBound(key.length, state.claimedTo - window.from, (i) => map[i]);
  const attempt = `${window.key}@${start}`;
  if (state.exhausted.has(attempt)) return null;
  for (let at = key.indexOf(state.key, start); at !== -1; at = key.indexOf(state.key, at + 1)) {
    const end = at + state.key.length;
    if (onWordBoundaries(key, at, end)) return { from: window.from + map[at], to: window.from + map[end - 1] + 1 };
  }
  state.exhausted.add(attempt);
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
): StandardCheckItem<E> | null {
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
    ...item,
    state: 'changed',
    range: { from: window.from + map[0], to: window.from + map[key.length - 1] + 1 },
    diff: diffWords(text, item.entry.targetText),
    changedWords: changedWords(text, item.entry.targetText),
    edit,
    editNotices: written?.notices ?? [],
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
