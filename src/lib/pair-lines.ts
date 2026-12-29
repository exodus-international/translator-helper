/**
 * Which line of a translation translates which line of its source.
 *
 * A translation starts out line for line with its source, but rarely stays so:
 * a blank line more, a paragraph split in two or not written yet, and every
 * line below has another number. Most of the structure survives translation,
 * though: headings, blank lines, lists, quotes, how long a line is, its numbers
 * and its names. So the two texts are lined up as a diff lines up two versions
 * of a file, on how alike two lines are in those rather than on their words.
 *
 * Lines are 1-based throughout, as the editor numbers them, frontmatter included.
 */

import { frontmatterBlock } from './frontmatter';

export interface LineRange {
  first: number;
  last: number;
}

export interface LinePairs {
  /** The translation's line for a source line; 0 when it has none. */
  toTranslation: Int32Array;
  /** The source's line for a translation line; 0 when it has none. */
  toSource: Int32Array;
  /**
   * Where the translation of the source's lines `first` to `last` can be: from
   * below the translation of the text above them to above that of the text
   * below them. More than their paired lines when there are lines no source
   * line is paired with, such as the second half of a paragraph split in two.
   * Null when nothing is written there.
   */
  between(first: number, last: number): LineRange | null;
}

/** Words the translation of a line should have. */
export interface ExpectedWords {
  text: string;
  /** They should be there as written, not in another grammatical form. */
  verbatim: boolean;
}

// ─── What a line is compared by ───────────────────────────

const BLANK = 0;
const TEXT = 1;
const HEADING = 2;
const BULLET = 3;
const RULE = 4;
const COMMENT = 5;
/** Added to the kind of a line in a blockquote. */
const QUOTED = 8;

const COMMENTS = /<!--[^]*?-->/g;
const TOKEN = /\p{N}+|[\p{L}\p{M}]{3,}/gu;
/** A line's first tokens are enough to know it by, and keep comparing two lines cheap. */
const MAX_TOKENS = 24;

interface Line {
  kind: number;
  /** Characters, comments left out. */
  length: number;
  tokens: string[];
  /** The tokens of each wording its translation should have word for word. */
  wordings: string[][];
}

/** The first `max` different tokens of `text`, and any of `wanted` further on. */
function tokensOf(text: string, max = MAX_TOKENS, wanted?: ReadonlySet<string>): string[] {
  const tokens = new Set<string>();
  for (const [token] of text.toLowerCase().matchAll(TOKEN)) {
    if (tokens.size < max || wanted?.has(token)) tokens.add(token);
    else if (!wanted?.size) break;
  }
  return [...tokens];
}

function readLine(raw: string, expected: readonly ExpectedWords[] = [], wanted?: ReadonlySet<string>): Line {
  const quote = /^[\s>]*/.exec(raw)![0];
  const content = raw.slice(quote.length).trimEnd();
  if (!content) return { kind: BLANK, length: 0, tokens: [], wordings: [] };
  const wording = content.includes('<!--') ? content.replace(COMMENTS, '').trim() : content;
  let kind = TEXT;
  if (!wording) kind = COMMENT;
  else if (/^#{1,6}\s/.test(wording)) kind = HEADING;
  else if (/^([-*_])(?:[ \t]*\1){2,}$/.test(wording)) kind = RULE;
  // A number may be a list's or, as "3. neděle postní", wording: it says nothing about the kind.
  else if (/^[-*+·•]\s/.test(wording)) kind = BULLET;
  return {
    kind: quote.includes('>') ? kind + QUOTED : kind,
    length: wording.length,
    tokens: tokensOf([...expected.map(({ text }) => text), content].join(' '), MAX_TOKENS, wanted),
    wordings: expected.flatMap(({ text, verbatim }) => {
      const tokens = verbatim ? tokensOf(text) : [];
      return tokens.length ? [tokens] : [];
    }),
  };
}

/** The tokens each line shares with any line of the other text, as sorted ids, and what sharing each is worth. */
function sharedTokens(source: Line[], translation: Line[]) {
  const count = (lines: Line[]) => {
    const counts = new Map<string, number>();
    for (const { tokens } of lines) for (const token of tokens) counts.set(token, (counts.get(token) ?? 0) + 1);
    return counts;
  };
  const inSource = count(source);
  const inTranslation = count(translation);
  const ids = new Map<string, number>();
  const worth: number[] = [];
  for (const [token, times] of inSource) {
    const other = inTranslation.get(token);
    if (!other) continue;
    ids.set(token, worth.length);
    // A name on one line of each settles it; one on every line says nothing.
    worth.push(1 / Math.max(times, other));
  }
  const idsOf = (lines: Line[]) =>
    lines.map(({ tokens }) => tokens.flatMap((token) => ids.get(token) ?? []).sort((a, b) => a - b));
  return {
    source: idsOf(source),
    translation: idsOf(translation),
    worth,
    wordings: source.map(({ wordings }) =>
      wordings.map((tokens) => ({
        ids: tokens.flatMap((token) => ids.get(token) ?? []).sort((a, b) => a - b),
        count: tokens.length,
      })),
    ),
  };
}

// ─── Scores ───────────────────────────────────────────────

const NEVER = -1e9;
const SAME_BLANK = 0.6;
const SAME_KIND = 1.5;
const OTHER_KIND = -1;
/** What lines of the same length are worth; one much longer than the other costs as much. */
const LENGTH = 1.5;
const MAX_SHARED = 1.5;
/**
 * What a line that has the whole wording expected of it is worth: more than
 * all its neighbours lose by it, as no likeness of theirs is as sure a sign.
 */
const EXPECTED_WORDING = 10;
/** Leaving a line without a pair, and starting a run of such lines: one gap is likelier than many. */
const SKIP_LINE = 0.7;
const SKIP_BLANK = 0.1;
const START_SKIPPING = 1.2;
/** How much better another pairing has to be than line for line, for a translation written so as far as it goes. */
const LINE_FOR_LINE = 1.5;

function scorer(source: Line[], translation: Line[]) {
  const total = (lines: Line[]) => lines.reduce((sum, line) => sum + line.length, 1);
  // Some languages take more letters than others; an unfinished translation doesn't.
  const ratio = Math.min(1.5, Math.max(0.7, total(translation) / total(source)));
  const expected = source.map((line) => line.length * ratio + 4);
  const actual = translation.map((line) => line.length + 4);
  const shared = sharedTokens(source, translation);

  return (i: number, j: number): number => {
    const a = source[i].kind;
    const b = translation[j].kind;
    if (a === BLANK || b === BLANK) return a === b ? SAME_BLANK : NEVER;
    const longer = Math.max(expected[i], actual[j]);
    const apart = Math.min(1, (1.4 * Math.abs(expected[i] - actual[j])) / longer);
    let score = (a === b ? SAME_KIND : OTHER_KIND) + LENGTH * (1 - 2 * apart);
    const left = shared.source[i];
    const right = shared.translation[j];
    let common = 0;
    for (let x = 0, y = 0; x < left.length && y < right.length; ) {
      if (left[x] === right[y]) {
        common += shared.worth[left[x]];
        x++;
        y++;
      } else if (left[x] < right[y]) x++;
      else y++;
    }
    if (common > 0) score += Math.min(MAX_SHARED, 2 * common);
    let held = 0;
    for (const { ids, count } of shared.wordings[i]) held = Math.max(held, countShared(ids, right) / count);
    // Lines may break elsewhere in the translation, so most of the wording counts too; a few words of it don't.
    if (held > 0.5) score += EXPECTED_WORDING * (2 * held - 1);
    return score;
  };
}

/** How many ids two sorted lists have in common. */
function countShared(left: number[], right: number[]): number {
  let count = 0;
  for (let x = 0, y = 0; x < left.length && y < right.length; ) {
    if (left[x] === right[y]) {
      count++;
      x++;
      y++;
    } else if (left[x] < right[y]) x++;
    else y++;
  }
  return count;
}

// ─── Lining up ────────────────────────────────────────────

/** How far lines may drift apart beyond what the difference in line counts explains. */
const DRIFT = 60;
/** The most pairs of lines compared: the editor does this at each pause in typing. */
const MAX_COMPARED = 3_000_000;

// How a cell was reached, for walking the best pairing back.
/** The pair ending here follows a pair, not a gap. */
const PAIR_AFTER_PAIR = 1;
/** The gap ending here skips a source line, not a translation line. */
const SKIPPED_SOURCE = 2;
/** The gap ending here starts here, after a pair. */
const GAP_AFTER_PAIR = 4;

/**
 * The best pairing of two lists of lines, in order: for each source index, the
 * translation's, or -1. A global alignment that charges for starting a gap
 * (Gotoh's), within a band around the diagonal.
 */
function align(source: Line[], translation: Line[]): Int32Array {
  const pairs = new Int32Array(source.length).fill(-1);
  const rows = source.length;
  const columns = translation.length;
  if (!source.some((line) => line.kind) || !translation.some((line) => line.kind)) return pairs;
  const score = scorer(source, translation);

  // Column minus row, for the cells compared.
  let low = Math.min(0, columns - rows) - DRIFT;
  let high = Math.max(0, columns - rows) + DRIFT;
  if ((high - low + 1) * rows > MAX_COMPARED) {
    const half = Math.max(1, Math.floor(MAX_COMPARED / rows / 2));
    low = Math.max(low, -half);
    high = Math.min(high, half);
  }
  const width = high - low + 1;
  const skip = (line: Line) => (line.kind === BLANK ? SKIP_BLANK : SKIP_LINE);
  // What leaving the translation's lines from each column on without a pair costs.
  const unpairedFrom = new Float64Array(columns + 1);
  for (let column = columns - 1; column >= 0; column--) {
    unpairedFrom[column] = unpairedFrom[column + 1] + skip(translation[column]);
  }

  // Cell (row, column) is at column - row - low. `paired` ends in a pair, `skipped` in a gap.
  let paired = new Float64Array(width + 2).fill(NEVER);
  let skipped = new Float64Array(width + 2).fill(NEVER);
  let nextPaired = new Float64Array(width + 2);
  let nextSkipped = new Float64Array(width + 2);
  const steps = new Uint8Array((rows + 1) * width);
  let best = NEVER;
  let bestRow = 0;
  let bestColumn = 0;
  let inPair = true;

  for (let row = 0; row <= rows; row++) {
    nextPaired.fill(NEVER);
    nextSkipped.fill(NEVER);
    const from = Math.max(0, row + low);
    const to = Math.min(columns, row + high);
    const skipRow = row > 0 ? skip(source[row - 1]) : 0;
    for (let column = from; column <= to; column++) {
      const at = column - row - low;
      let step = 0;
      if (row === 0 && column === 0) nextPaired[at] = 0;
      if (row > 0 && column > 0) {
        const before = Math.max(paired[at], skipped[at]);
        if (before > NEVER / 2) {
          nextPaired[at] = before + score(row - 1, column - 1);
          if (paired[at] >= skipped[at]) step |= PAIR_AFTER_PAIR;
        }
      }
      // The cell above is one further along the previous row's band.
      const above = row > 0 ? Math.max(paired[at + 1] - START_SKIPPING, skipped[at + 1]) - skipRow : NEVER;
      const beside =
        column > from
          ? Math.max(nextPaired[at - 1] - START_SKIPPING, nextSkipped[at - 1]) - skip(translation[column - 1])
          : NEVER;
      if (Math.max(above, beside) > NEVER / 2) {
        nextSkipped[at] = Math.max(above, beside);
        if (above >= beside) {
          step |= SKIPPED_SOURCE;
          if (paired[at + 1] - START_SKIPPING >= skipped[at + 1]) step |= GAP_AFTER_PAIR;
        } else if (nextPaired[at - 1] - START_SKIPPING >= nextSkipped[at - 1]) step |= GAP_AFTER_PAIR;
      }
      steps[row * width + at] = step;
      // Source lines left at the end cost nothing: their translation may not be written yet.
      if (row === rows || column === columns) {
        const start = column < columns ? START_SKIPPING : 0;
        const end = Math.max(nextPaired[at] - start, nextSkipped[at]) - unpairedFrom[column];
        if (end > best) {
          [best, bestRow, bestColumn] = [end, row, column];
          inPair = nextPaired[at] - start >= nextSkipped[at];
        }
      }
    }
    [paired, nextPaired] = [nextPaired, paired];
    [skipped, nextSkipped] = [nextSkipped, skipped];
  }

  if (columns <= rows) {
    let straight = 0;
    for (let i = 0; i < columns && straight > NEVER / 2; i++) straight += score(i, i);
    if (straight + LINE_FOR_LINE >= best) return pairs.map((_, i) => (i < columns ? i : -1));
  }

  for (let row = bestRow, column = bestColumn; row > 0 || column > 0; ) {
    const step = steps[row * width + column - row - low];
    if (inPair) {
      pairs[--row] = --column;
      inPair = (step & PAIR_AFTER_PAIR) !== 0;
    } else {
      if (step & SKIPPED_SOURCE) row--;
      else column--;
      inPair = (step & GAP_AFTER_PAIR) !== 0;
    }
  }
  return pairs;
}

// ─── The two texts ────────────────────────────────────────

/**
 * Lines up `translation` with `source`; frontmatter only with frontmatter.
 * `expected` holds, by source line, words its translation should have: the
 * line that has a verbatim wording whole is that line's translation, whatever
 * the lines around it look like.
 */
export function pairLines(
  source: string,
  translation: string,
  expected: ReadonlyMap<number, readonly ExpectedWords[]> = new Map(),
): LinePairs {
  const sourceLines = source.split('\n').map((line, i) => readLine(line, expected.get(i + 1)));
  const wanted = new Set(sourceLines.flatMap(({ wordings }) => wordings.flat()));
  const translationLines = translation.split('\n').map((line) => readLine(line, [], wanted));
  const toTranslation = new Int32Array(sourceLines.length + 1);
  const toSource = new Int32Array(translationLines.length + 1);
  const pairUp = (from: number, to: number, otherFrom: number, otherTo: number) => {
    align(sourceLines.slice(from, to), translationLines.slice(otherFrom, otherTo)).forEach((pair, i) => {
      if (pair < 0) return;
      toTranslation[from + i + 1] = otherFrom + pair + 1;
      toSource[otherFrom + pair + 1] = from + i + 1;
    });
  };
  const sourceBody = frontmatterLines(source);
  const translationBody = frontmatterLines(translation);
  pairUp(0, sourceBody, 0, translationBody);
  pairUp(sourceBody, sourceLines.length, translationBody, translationLines.length);

  const hasWording = (line: number) => translationLines[line - 1].kind !== BLANK;
  // The nearest translated text at or above each source line, and at or below it.
  const above = new Int32Array(sourceLines.length + 2);
  const below = new Int32Array(sourceLines.length + 2);
  for (let line = 1; line <= sourceLines.length; line++) {
    const pair = toTranslation[line];
    const start = line > sourceBody ? translationBody : 0;
    above[line] = pair && hasWording(pair) ? pair : Math.max(above[line - 1], start);
  }
  below[sourceLines.length + 1] = translationLines.length + 1;
  for (let line = sourceLines.length; line >= 1; line--) {
    const pair = toTranslation[line];
    const end = line > sourceBody ? translationLines.length : translationBody;
    below[line] = pair && hasWording(pair) ? pair : Math.min(below[line + 1], end + 1);
  }

  return {
    toTranslation,
    toSource,
    between(from, to) {
      let first = Math.max(above[from - 1], from > sourceBody ? translationBody : 0) + 1;
      let last = Math.min(below[to + 1], to > sourceBody ? translationLines.length + 1 : translationBody + 1) - 1;
      while (first <= last && !hasWording(first)) first++;
      while (first <= last && !hasWording(last)) last--;
      return first <= last ? { first, last } : null;
    },
  };
}

/** How many lines the frontmatter takes, its delimiters included. */
function frontmatterLines(text: string): number {
  const block = frontmatterBlock(text);
  return block ? block.split('\n').length : 0;
}
