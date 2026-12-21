/**
 * Finding Scripture citations and the passages they quote, in a source or a
 * translation. Pure: no Bible, no DOM, so the editor, the Scripture check and
 * the automatic translation's reading placeholders share it.
 *
 * A match here is only a candidate. "Day 3,4" and "At 5:30" look like
 * citations; the Bible resolver decides (unknown_book, unparseable), so the
 * patterns can afford to be generous.
 */

import { TAG_NAMES } from '@/domain/bible/lib/abbreviations';

// ─── Citations ────────────────────────────────────────────

export type CitationNotation = 'english' | 'target';

export interface Citation {
  /** The citation as written, whitespace collapsed: what goes to the resolver. */
  text: string;
  /** As written, for finding it again. */
  raw: string;
  from: number;
  to: number;
  /**
   * `english` is RSV-CE numbering by convention ("John 3:16"); `target` is the
   * continental "Iv 3,16", which may already use the target Bible's numbering.
   */
  notation: CitationNotation;
}

// Spaces only, never a newline: a book at the end of one line and a number
// at the start of the next are not a citation.
const SP = '[ \\u00a0]';
// The lower-case words of the book names a `verse_tag` is written with ("Skutky apoštolov", "Pieseň piesní").
const TAG_NAME_TAILS = Object.values(TAG_NAMES)
  .flatMap((names) => Object.values(names))
  .flatMap((name) => name.match(/(?<=\p{L}) (\p{Ll}.*)$/u)?.[1].replaceAll(' ', SP) ?? [])
  .join('|');
// "1 Kor", "I John", "First John", "2. Mojż", "Song of Songs", "Skutky apoštolov",
// "Ps.", "Žid"; a single letter too ("J 3,16" is Czech for John).
const BOOK = String.raw`(?:(?:[1-4]|IV|I{1,3})\.?${SP}?|(?:First|Second|Third|1st|2nd|3rd)${SP})?\p{Lu}\p{Ll}*\.?(?:${SP}of(?:${SP}the)?${SP}\p{Lu}\p{Ll}+|${SP}(?:${TAG_NAME_TAILS}))?`;
const DASH = String.raw`${SP}?[-–]${SP}?`;
// A part of a verse: "27a", "5ab", "8abcd" (lectionaries cite half verses).
const PART = '[a-z]{0,5}';
// "and", "or" between list items: "Psalm 118:1 and 8-9", "Ps 25,10 i 14".
const EN_AND = String.raw`${SP}(?:and|or|&)${SP}`;
const EU_AND = String.raw`${SP}(?:i|and|und|a|és|in)${SP}`;
// English: "3:16", "3:16-18", "3:16-4:2", then ", 20", "; 4:1". A continuation
// that is the number of the next book ("; 2 Peter") is left alone.
const EN_RANGE = String.raw`\d{1,3}(?::\d{1,3})?${PART}(?:${DASH}\d{1,3}(?::\d{1,3})?${PART})?`;
const ENGLISH = String.raw`\d{1,3}:\d{1,3}${PART}(?:${DASH}\d{1,3}(?::\d{1,3})?${PART})?(?:(?:${SP}?[,;]${SP}?|${EN_AND})${EN_RANGE}(?![\d:\p{L}]|${SP}?\p{Lu}))*`;
// Continental: "3,16", "3,16-18", "3,16-4,2", ".20" or ". 20" (Croatian) for a
// verse list and "; 6,1" for another chapter. A list item is never the number
// of the next book or chapter ("Iv 3,16. 2 Kor 5,17", "1Kor 13,4 i 2. Kor 5,17",
// "Mt 5,3. 6,1"). The comma may have a space after it, as Ukrainian writes it
// ("Ів. 3, 16").
const LIST_ITEM = String.raw`\d{1,3}${PART}(?:[-–]\d{1,3}${PART})?(?![\d,:\p{L}]|${SP}?\p{Lu}|\.${SP}?\p{Lu}\p{Ll}*\.?${SP}?\d)`;
const EU_VERSES = String.raw`\d{1,3}${PART}(?:${DASH}\d{1,3}(?:,${SP}?\d{1,3})?${PART})?(?:(?:\.${SP}?|${EU_AND})${LIST_ITEM})*`;
const CONTINENTAL = String.raw`\d{1,3},${SP}?${EU_VERSES}(?:;${SP}?\d{1,3},${SP}?${EU_VERSES})*`;

// Books of one chapter are cited by verse alone ("Jude 5", "Jd 5-13", "Flm 4-7. 10"),
// as every Bible here writes them. Only these names, so "Mt 5" or "Day 9" never
// becomes a citation.
const ONE_CHAPTER_BOOK = String.raw`(?:[23]\.?${SP}?(?:John|Jn|Iv|Ivanova|Joh|Johannes|J|Janův|Jánov|Janez|János|Івана|Іван|Ів|Йоана|Йоан|Йо)|Jude|Judas|Juda|Jud|Júdás|Júd|Jd|Ju|Obadiah|Obad|Obadija|Obadja|Obd|Ob|Abdiáša|Abdiáš|Abdijáš|Abdiás|Abdija|Abd|Philemon|Philem|Phlm|Filemonovi|Filemonu|Filemon|Filem|Flm|Fm|Юди|Юда|Юд|Авдія|Авдій|Авд|Овдія|Овдій|Овд|Филимона|Филимон|Филим|Флм)\.?`;
const VERSES_ONLY = String.raw`\d{1,3}${PART}(?:${DASH}\d{1,3}${PART})?(?:(?:[.,]${SP}?|${EU_AND}|${EN_AND})${LIST_ITEM})*`;

const CITATION = new RegExp(
  String.raw`(?<![\p{L}\p{N}])(?:${BOOK}${SP}?(?:${ENGLISH}|${CONTINENTAL})|${ONE_CHAPTER_BOOK}${SP}${VERSES_ONLY})(?![\p{L}\p{N}])`,
  'gu',
);

export const normalizeCitation = (citation: string) => citation.replace(/\s+/g, ' ').trim();

/**
 * Two ways of writing the same citation compare equal: spacing, case and the
 * kind of dash do not matter ("Iv 3, 16–18" is "Iv 3,16-18").
 */
export const citationKey = (citation: string) =>
  citation
    .normalize('NFC')
    .toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/[\s.]+/g, '');

/** Every candidate citation in the text, in order. */
export function findCitations(text: string): Citation[] {
  const out: Citation[] = [];
  for (const match of text.matchAll(CITATION)) {
    const from = match.index;
    const raw = match[0];
    out.push({
      text: normalizeCitation(raw),
      raw,
      from,
      to: from + raw.length,
      notation: raw.includes(':') ? 'english' : 'target',
    });
  }
  return out;
}

// ─── Readings ─────────────────────────────────────────────

export interface Reading {
  citation: string;
  /** Line indexes of the italic text, end exclusive. */
  start: number;
  end: number;
  /** The source prints a verse per line rather than one paragraph. */
  linePerVerse: boolean;
  /** How the source sets the text: its paragraphs and line breaks. */
  layout: ReadingBlock[];
  text: string;
}

/** One paragraph or stanza of a reading: the lines between two blank lines. */
export interface ReadingBlock {
  lines: number;
  words: number;
  /** Each line as a reader sees it: where the block breaks its lines, and on which words. */
  text: string[];
  /** The `<br>` the block ends its lines with, as written; null when it has none. */
  lineBreak: string | null;
}

type LineEnd = 'stop' | 'pause' | 'comma' | 'none';

const LINE_BREAK = /<br\s*\/?>/i;
const CLOSING_MARKS = /["'“”„‘’‚»«)\]\s]+$/u;

/** The punctuation a piece of text ends with, closing quotation marks aside. */
function lineEnd(text: string): LineEnd {
  const bare = text.replace(CLOSING_MARKS, '');
  if (/[.!?…]$/.test(bare)) return 'stop';
  if (/[;:]$/.test(bare)) return 'pause';
  if (/[,–—-]$/.test(bare)) return 'comma';
  return 'none';
}

/** The paragraphs and stanzas of a reading, from its lines as written. */
export function readingLayout(lines: string[]): ReadingBlock[] {
  const blocks: ReadingBlock[] = [];
  let open: ReadingBlock | null = null;
  for (const line of lines) {
    if (!line.trim()) {
      open = null;
      continue;
    }
    if (!open) {
      open = { lines: 0, words: 0, text: [], lineBreak: null };
      blocks.push(open);
    }
    const plain = plainText(line);
    open.lines++;
    open.words += words(plain).length;
    open.text.push(plain);
    open.lineBreak ??= line.match(LINE_BREAK)?.[0] ?? null;
  }
  return blocks;
}

const READING_END = /^\s*(?:#{1,6}\s|<span\b|(?:-{3,}|\*{3,})\s*$)/;

/**
 * The reading's text after line `line`: up to the next heading, citation line
 * or rule. It may hold elisions (". . .") and plain paragraphs between the
 * italic ones, so it is never cut at the first one. It must start in italics.
 */
export function readingAfter(lines: string[], citation: string, line: number): Reading | null {
  let start = line + 1;
  while (start < lines.length && !lines[start].trim()) start++;
  if (!/^[*_]/.test(lines[start]?.trim() ?? '')) return null;
  let end = start;
  for (let i = start; i < lines.length && !READING_END.test(lines[i]); i++) {
    if (lines[i].trim()) end = i + 1;
  }
  const text = lines.slice(start, end).filter((l) => l.trim());
  return {
    citation,
    start,
    end,
    linePerVerse: text.length > 1,
    layout: readingLayout(lines.slice(start, end)),
    text: text.join(' '),
  };
}

const escapeMarkdown = (text: string) => text.replace(/([\\*_`])/g, '\\$1');

/** The share of the words that lies before each cut: `[0, …, 1]`, one entry more than `sizes`. */
function shares(sizes: number[]): number[] {
  const total = sizes.reduce((sum, n) => sum + n, 0);
  let sum = 0;
  return [0, ...sizes.map((n) => (total ? (sum += n) / total : 1))];
}

/**
 * How many of `count` verses are printed by the end of each block. A block
 * ends at the verse boundary nearest to where it ends in `weights`, the same
 * passage in the language of the layout; a block never ends inside a verse.
 */
function blockEnds(layout: ReadingBlock[], weights: string[], count: number): number[] {
  const blockAt = shares(layout.map((b) => b.words));
  const verseAt = shares(weights.map((w) => words(w).length));
  let from = 0;
  return layout.map((_, i) => {
    if (i === layout.length - 1) return count;
    let nearest = from;
    for (let k = from; k < verseAt.length; k++) {
      if (Math.abs(verseAt[k] - blockAt[i + 1]) < Math.abs(verseAt[nearest] - blockAt[i + 1])) nearest = k;
    }
    from = nearest;
    // The two Bibles may count the passage's verses differently.
    return weights.length === count ? nearest : Math.round((nearest * count) / weights.length);
  });
}

// ─── Breaking a reading into the document's lines ────────

const STRENGTH: Record<LineEnd, number> = { none: 0, comma: 1, pause: 2, stop: 3 };
// Costs are in words: a place this much worse is taken only when it lies that
// many words nearer to where the document breaks its own line.
const MISSING_PUNCTUATION = 6;
const INSIDE_CLAUSE = 3;
const WEAKER_OR_STRONGER = 0.5;
const POETIC_LINE = 0.25;
const AFTER_SHORT_WORD = 3;
const BEFORE_SHORT_WORD = -1;
const LONE_WORD = 4;
const STANZA_INSIDE_CLAUSE = 6;
const isShortWord = (word: string | undefined) => !!word && /^\p{L}{1,2}$/u.test(word);

interface Words {
  tokens: string[];
  /** The punctuation after each word. */
  ends: LineEnd[];
  /** The word ends a verse. */
  verseEnd: boolean[];
  /** The word ends one of the Bible's own poetic lines. */
  poeticEnd: boolean[];
  /** The words of each verse. */
  verseWords: number[];
}

/** Verses, each given as its poetic lines, as one run of words. */
function wordsOf(verses: string[][]): Words {
  const out: Words = { tokens: [], ends: [], verseEnd: [], poeticEnd: [], verseWords: [] };
  for (const verse of verses) {
    const before = out.tokens.length;
    for (const line of verse) {
      const start = out.tokens.length;
      for (const word of line.split(' ').filter(Boolean)) {
        out.tokens.push(word);
        out.ends.push(lineEnd(word));
        out.verseEnd.push(false);
        out.poeticEnd.push(false);
      }
      if (out.tokens.length > start) out.poeticEnd[out.tokens.length - 1] = true;
    }
    if (out.tokens.length > before) out.verseEnd[out.tokens.length - 1] = true;
    out.verseWords.push(out.tokens.length - before);
  }
  return out;
}

/** A line the document ends: with which punctuation, how many words it has, and whether it closes a stanza. */
interface Line {
  end: LineEnd;
  words: number;
  closesStanza: boolean;
}

/**
 * What it costs to end `line` after word `at`. A verse end is always a good
 * place; punctuation is good where the document has punctuation too. Inside a
 * clause a line ends only where the document's does, and then before a short
 * word ("a", "i", "na") rather than after one. A stanza never ends inside a
 * clause when it can end after one.
 */
function breakCost(line: Line, text: Words, at: number): number {
  if (text.verseEnd[at]) return 0;
  const found = text.ends[at];
  const stanza = line.closesStanza && STRENGTH[found] < STRENGTH.pause ? STANZA_INSIDE_CLAUSE : 0;
  if (text.poeticEnd[at]) return POETIC_LINE + stanza;
  if (found === 'none') {
    const base = line.end === 'none' ? INSIDE_CLAUSE : MISSING_PUNCTUATION;
    const before = isShortWord(text.tokens[at]) ? AFTER_SHORT_WORD : 0;
    const after = isShortWord(text.tokens[at + 1]) ? BEFORE_SHORT_WORD : 0;
    return base + before + after + stanza;
  }
  return WEAKER_OR_STRONGER * Math.abs(STRENGTH[found] - Math.max(STRENGTH[line.end], 1)) + stanza;
}

/**
 * The words on `lines.length` lines. Line `j` ends as near to `ideal[j]`
 * words from the start as the text has a fit place to end one; the last line
 * takes the rest. Every line gets a word; the words and their order stay.
 */
function breakLines(text: Words, lines: Line[], ideal: number[]): string[] {
  const { tokens } = text;
  const size = tokens.length;
  const cuts = lines.length - 1;
  if (cuts <= 0) return size ? [tokens.join(' ')] : [];
  // A line of one word where the document's line has several reads as a mistake.
  const lone = (line: number, length: number) => (length === 1 && lines[line].words > 2 ? LONE_WORD : 0);

  // best[j][c]: the least cost of the first j + 1 cuts when cut j has c words before it.
  const best: number[][] = [];
  const from: number[][] = [];
  for (let j = 0; j < cuts; j++) {
    best.push(new Array<number>(size + 1).fill(Infinity));
    from.push(new Array<number>(size + 1).fill(0));
    // The cheapest earlier cut that leaves this line two words or more.
    let longer = Infinity;
    let longerAt = 0;
    for (let c = j + 1; c <= size - (cuts - j); c++) {
      let least = lone(0, c);
      let leastAt = 0;
      if (j > 0) {
        if (c >= 2 && best[j - 1][c - 2] < longer) {
          longer = best[j - 1][c - 2];
          longerAt = c - 2;
        }
        const oneWord = best[j - 1][c - 1] + lone(j, 1);
        least = Math.min(longer, oneWord);
        leastAt = longer <= oneWord ? longerAt : c - 1;
      }
      best[j][c] = least + Math.abs(c - ideal[j]) + breakCost(lines[j], text, c - 1);
      from[j][c] = leastAt;
    }
  }
  let at = cuts;
  let least = Infinity;
  for (let c = cuts; c < size; c++) {
    const cost = best[cuts - 1][c] + lone(cuts, size - c);
    if (cost < least) {
      least = cost;
      at = c;
    }
  }
  const ends: number[] = [];
  for (let j = cuts - 1; j >= 0; j--) {
    ends.unshift(at);
    at = from[j][at];
  }
  const out: string[] = [];
  let start = 0;
  for (const end of [...ends, size]) {
    out.push(tokens.slice(start, end).join(' '));
    start = end;
  }
  return out;
}

// Past this many cells the table costs more than the alignment is worth.
const MAX_ALIGN_CELLS = 2_000_000;
// Fewer shared words than this and the lines are another text, or another language.
const MIN_ALIGNED = 0.5;

/**
 * How many words of `passage` lie before the end of each line but the last,
 * found by matching the lines' words to the passage's in order. A document may
 * print a verse in part ("7bc") or leave verses out; its lines still end where
 * their own last words stand in the passage. Null when the lines are not the
 * passage's text.
 */
function lineEndsIn(lineText: string[], passage: string[]): number[] | null {
  const lineWords = lineText.map((line) => words(line));
  const a = lineWords.flat();
  const b = passage.flatMap((verse) => words(verse));
  if (a.length === 0 || b.length === 0 || (a.length + 1) * (b.length + 1) > MAX_ALIGN_CELLS) return null;

  // Longest common subsequence, filled from the end so the walk runs forwards.
  const width = b.length + 1;
  const lcs = new Uint16Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i * width + j] = a[i] === b[j] ? lcs[(i + 1) * width + j + 1] + 1 : Math.max(lcs[(i + 1) * width + j], lcs[i * width + j + 1]);
    }
  }
  if (lcs[0] / a.length < MIN_ALIGNED) return null;
  const matched = new Array<number>(a.length).fill(-1);
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) matched[i++] = j++;
    else if (lcs[(i + 1) * width + j] >= lcs[i * width + j + 1]) i++;
    else j++;
  }

  const out: number[] = [];
  let end = 0;
  for (const line of lineWords.slice(0, -1)) {
    end += line.length;
    // The passage's words up to the line's last matched word, and from the next line's first.
    let before = end - 1;
    while (before >= 0 && matched[before] < 0) before--;
    let after = end;
    while (after < a.length && matched[after] < 0) after++;
    const low = before >= 0 ? matched[before] + 1 : 0;
    const high = after < a.length ? matched[after] : b.length;
    out.push(before === end - 1 ? low : after === end ? high : (low + high) / 2);
  }
  return out;
}

/**
 * Where a place in `weights` falls among the target's words, `count` words
 * into it. Verses are the fixed points: two thirds into the second verse of
 * `weights` is two thirds into the second verse of the target, however the two
 * languages differ in length.
 */
function wordAt(count: number, weights: number[], verseWords: number[]): number {
  const total = verseWords.reduce((sum, n) => sum + n, 0);
  const weight = weights.reduce((sum, n) => sum + n, 0);
  if (weights.length !== verseWords.length) return weight ? (count / weight) * total : total;
  let before = 0;
  let weightBefore = 0;
  for (let i = 0; i < verseWords.length; i++) {
    if (count <= weightBefore + weights[i] || i === verseWords.length - 1) {
      return before + (weights[i] > 0 ? Math.min((count - weightBefore) / weights[i], 1) : 1) * verseWords[i];
    }
    before += verseWords[i];
    weightBefore += weights[i];
  }
  return total;
}

/**
 * The verses on the lines of `layout`, block by block. The whole reading is
 * broken at once, so a stanza may end inside a verse where the document's does.
 * When the text has fewer words than the document has lines, each block keeps
 * whole verses and as many lines as its words allow.
 */
function linesLike(verses: string[][], layout: ReadingBlock[], weights: string[]): string[][] {
  const all = wordsOf(verses);
  const lineCount = layout.reduce((sum, b) => sum + b.lines, 0);
  if (all.tokens.length >= lineCount) {
    const lines: Line[] = layout.flatMap((b) =>
      Array.from({ length: b.lines }, (_, i) => ({
        end: lineEnd(b.text[i] ?? ''),
        words: words(b.text[i] ?? '').length || 1,
        closesStanza: i === b.lines - 1,
      })),
    );
    const weightWords = weights.map((w) => words(w).length);
    // Where each line ends in the passage: by its words when the lines are the passage's text, by its length otherwise.
    const byWords = lineEndsIn(layout.flatMap((b) => Array.from({ length: b.lines }, (_, i) => b.text[i] ?? '')), weights);
    const total = weightWords.reduce((sum, n) => sum + n, 0);
    const byLength = shares(lines.map((l) => l.words))
      .slice(1, -1)
      .map((share) => share * total);
    const ideal = (byWords ?? byLength).map((count) => wordAt(count, weightWords, all.verseWords));
    const broken = breakLines(all, lines, ideal);
    let at = 0;
    return layout.map((b) => broken.slice(at, (at += b.lines)));
  }
  const ends = blockEnds(layout, weights, verses.length);
  let from = 0;
  return layout.map((block, i) => {
    const to = Math.max(from, ends[i]);
    const part = wordsOf(verses.slice(from, to));
    from = to;
    const count = Math.min(block.lines, part.tokens.length);
    const lines: Line[] = Array.from({ length: count }, () => ({ end: 'none', words: 1, closesStanza: false }));
    return breakLines(
      part,
      lines,
      lines.slice(1).map((_, j) => ((j + 1) * part.tokens.length) / count),
    );
  });
}

/**
 * Verses as an italic reading, set like `layout`: the same paragraphs and
 * stanzas, and in each as many lines as the document has there, with its
 * `<br>` when it uses one. The editor pairs source and translation line by
 * line, so a filled reading follows the lines of the text it stands beside
 * rather than the Bible's own. An empty layout is one paragraph.
 *
 * `weights` is the passage verse by verse in the language of the layout, when
 * `verses` is in another: it says where in the passage each line ends.
 */
export function formatReading(verses: string[], layout: ReadingBlock[], weights: string[] = verses): string {
  // A verse of poetry keeps its own lines, as the Bible breaks them: a line of the reading ends there when it can.
  const text = verses.map((v) =>
    v
      .split('\n')
      .map((line) => escapeMarkdown(line.replace(/\s+/g, ' ').trim()))
      .filter(Boolean),
  );
  const blocks: ReadingBlock[] = layout.length ? layout : [{ lines: 1, words: 0, text: [], lineBreak: null }];
  return linesLike(text, blocks, weights)
    .flatMap((lines, i) => (lines.length ? [`*${lines.join(blocks[i].lineBreak ? ` ${blocks[i].lineBreak}\n` : '\n')}*`] : []))
    .join('\n\n');
}

/** Official text for inside a quotation: one line, Markdown escaped. */
export const formatInlineQuote = (verses: string[]) =>
  escapeMarkdown(verses.map((v) => v.replace(/\s+/g, ' ').trim()).join(' '));

/** What a reader sees of Markdown text: no emphasis markers, no escapes, no tags. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/<[^>]*>/g, ' ')
    .replace(/\\([\\*_`])|[*_]+/g, (_marker, escaped?: string) => escaped ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

// ─── The passage a citation quotes ────────────────────────

export interface QuotedText {
  /** `reading`: the italic block under a citation line; `quote`: a quotation beside the citation. */
  kind: 'reading' | 'quote';
  from: number;
  to: number;
  /** The text as written, Markdown and all. */
  raw: string;
  /** What a reader sees. */
  plain: string;
  /** A reading printed a verse per line. */
  linePerVerse: boolean;
  /** A reading's paragraphs and line breaks. */
  layout: ReadingBlock[];
}

// Closing mark → the opening marks it closes, for English, Croatian, German,
// Hungarian, Czech, Slovak and Slovene typography.
const OPENERS: Record<string, string[]> = {
  '"': ['"'],
  '”': ['“', '„'],
  '“': ['„'],
  '«': ['»'],
  '»': ['«'],
  '’': ['‘', '‚'],
  '‘': ['‚'],
};
const CLOSERS: Record<string, string[]> = {};
for (const [close, opens] of Object.entries(OPENERS)) {
  for (const open of opens) (CLOSERS[open] ??= []).push(close);
}

// What may stand between a quotation and its citation: `" — Ps 46:10`,
// `" (Iv 3,16)`, `Iv 3,16: „…“`, and emphasis around either.
const GAP_BEFORE = /[\s—–\-(,:*_]*$/u;
const GAP_AFTER = /^[\s—–\-):,*_]*/u;
const MAX_GAP = 6;

function lineBounds(text: string, from: number, to: number) {
  const start = text.lastIndexOf('\n', from - 1) + 1;
  const newline = text.indexOf('\n', to);
  return { start, end: newline === -1 ? text.length : newline };
}

/** A line that holds the citation and nothing a reader would read besides it. */
function isCitationLine(line: string, citation: string): boolean {
  const rest = line.replace(citation, ' ').replace(/<[^>]*>/g, ' ');
  return !/[\p{L}\p{N}]/u.test(rest) && line.includes(citation);
}

function quoted(text: string, from: number, to: number, kind: QuotedText['kind'], linePerVerse = false): QuotedText {
  const raw = text.slice(from, to);
  return { kind, from, to, raw, plain: plainText(raw), linePerVerse, layout: readingLayout(raw.split('\n')) };
}

/**
 * The passage the citation at `citation` quotes, if the document quotes one: the
 * reading under a line that holds only the citation (as automatic translation
 * finds readings), or a quotation right before or after an inline citation. The range
 * is the text inside the quotation marks, or the reading's italic lines.
 */
export function findQuotedText(text: string, citation: Pick<Citation, 'from' | 'to'>): QuotedText | null {
  const { start, end } = lineBounds(text, citation.from, citation.to);
  const line = text.slice(start, end);
  const written = text.slice(citation.from, citation.to);

  if (isCitationLine(line, written)) {
    const lines = text.split('\n');
    const lineIndex = text.slice(0, start).split('\n').length - 1;
    const reading = readingAfter(lines, written, lineIndex);
    if (!reading) return null;
    const lineStart = (index: number) => lines.slice(0, index).reduce((sum, l) => sum + l.length + 1, 0);
    const to = lineStart(reading.end - 1) + lines[reading.end - 1].length;
    return quoted(text, lineStart(reading.start), to, 'reading', reading.linePerVerse);
  }

  // A quotation that ends just before the citation.
  const before = text.slice(start, citation.from);
  const gapBefore = before.match(GAP_BEFORE)?.[0] ?? '';
  const closeAt = before.length - gapBefore.length - 1;
  if (gapBefore.length <= MAX_GAP && closeAt > 0) {
    const openers = OPENERS[before[closeAt]];
    if (openers) {
      const openAt = Math.max(...openers.map((o) => before.lastIndexOf(o, closeAt - 1)));
      if (openAt >= 0 && closeAt - openAt > 1) return quoted(text, start + openAt + 1, start + closeAt, 'quote');
    }
  }

  // A quotation that starts just after it.
  const after = text.slice(citation.to, end);
  const gapAfter = after.match(GAP_AFTER)?.[0] ?? '';
  const openAt = gapAfter.length;
  if (gapAfter.length <= MAX_GAP && openAt < after.length) {
    const closers = CLOSERS[after[openAt]];
    if (closers) {
      const closes = closers.map((c) => after.indexOf(c, openAt + 1)).filter((i) => i > openAt + 1);
      if (closes.length) {
        return quoted(text, citation.to + openAt + 1, citation.to + Math.min(...closes), 'quote');
      }
    }
  }
  return null;
}

const HEADING = /^#{1,6}[ \t]/;
const FRONTMATTER_BLOCK = /^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;
export const READING_HEADING = /^#{1,6}[ \t]+A Reading\b/;
const VERSE_TAG_VALUE = /^verse_tag:[ \t]*(.*)$/m;

/**
 * The day's reading when the document does not say which passage it is: an
 * empty or missing `verse_tag` and one "A Reading" heading with italic text
 * under it. Null otherwise.
 */
export function untaggedReading(source: string): { heading: string; text: string } | null {
  const frontmatter = source.match(FRONTMATTER_BLOCK)?.[0] ?? '';
  const tag = frontmatter.match(VERSE_TAG_VALUE)?.[1].trim().replace(/^["']|["']$/g, '');
  if (tag) return null;
  const lines = source.slice(frontmatter.length).split('\n');
  const headings = lines.flatMap((line, i) => (READING_HEADING.test(line) ? [i] : []));
  if (headings.length !== 1) return null;
  const reading = readingAfter(lines, '', headings[0]);
  if (!reading) return null;
  return { heading: lines[headings[0]].replace(/^#+\s*/, '').trim(), text: plainText(reading.text) };
}

/**
 * Where a document's `verse_tag` is written: its whole `verse_tag:` line and
 * the value on it, or, with no such line, an empty range at the start of the
 * frontmatter's closing `---`. Null when the document has no frontmatter.
 */
export function verseTagLine(text: string): { from: number; to: number; line: string; value: string } | null {
  const block = text.match(FRONTMATTER_BLOCK)?.[0];
  if (!block) return null;
  const match = /^verse_tag:[ \t]*(.*?)[ \t]*\r?$/m.exec(block);
  if (match) {
    const line = match[0].replace(/\r$/, '');
    const value = match[1].replace(/^(["'])(.*)\1$/, '$2').trim();
    return { from: match.index, to: match.index + line.length, line, value };
  }
  const close = block.lastIndexOf('\n---') + 1;
  return { from: close, to: close, line: '', value: '' };
}

/** Whether the citation sits on the frontmatter's `verse_tag:` line. */
export function isVerseTag(text: string, citation: Pick<Citation, 'from' | 'to'>): boolean {
  const frontmatter = text.match(FRONTMATTER_BLOCK)?.[0].length ?? 0;
  const { start, end } = lineBounds(text, citation.from, citation.to);
  return citation.to <= frontmatter && /^verse_tag:/.test(text.slice(start, end));
}

/**
 * The italic readings under the body's headings. The `verse_tag` passage is
 * read under one of them, but a translated heading need not say "A Reading",
 * so the caller picks the one whose text is the passage.
 */
export function headingReadings(text: string): QuotedText[] {
  const lines = text.split('\n');
  const offsets: number[] = [];
  let at = 0;
  for (const line of lines) {
    offsets.push(at);
    at += line.length + 1;
  }
  const bodyStart = text.match(FRONTMATTER_BLOCK)?.[0].length ?? 0;
  const out: QuotedText[] = [];
  lines.forEach((line, i) => {
    if (offsets[i] < bodyStart || !HEADING.test(line)) return;
    const reading = readingAfter(lines, '', i);
    if (!reading) return;
    const to = offsets[reading.end - 1] + lines[reading.end - 1].length;
    out.push(quoted(text, offsets[reading.start], to, 'reading', reading.linePerVerse));
  });
  return out;
}

// ─── Comparing texts ──────────────────────────────────────

const words = (text: string) => text.toLowerCase().match(/\p{L}+/gu) ?? [];

/** How much two texts share their words, from 0 to 1 (the Dice coefficient over word counts). */
export function similarity(a: string, b: string): number {
  const wa = words(a);
  const wb = words(b);
  if (wa.length + wb.length === 0) return 1;
  const counts = new Map<string, number>();
  for (const w of wa) counts.set(w, (counts.get(w) ?? 0) + 1);
  let shared = 0;
  for (const w of wb) {
    const n = counts.get(w) ?? 0;
    if (n > 0) {
      shared++;
      counts.set(w, n - 1);
    }
  }
  return (2 * shared) / (wa.length + wb.length);
}

/** How much of `part`'s words `whole` has, from 0 to 1: a quotation of a few words from a long verse scores high. */
export function coverage(part: string, whole: string): number {
  const words = (text: string) => text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const pool = new Map<string, number>();
  for (const w of words(whole)) pool.set(w, (pool.get(w) ?? 0) + 1);
  const quoted = words(part);
  let found = 0;
  for (const w of quoted) {
    const left = pool.get(w) ?? 0;
    if (left > 0) {
      found++;
      pool.set(w, left - 1);
    }
  }
  return quoted.length ? found / quoted.length : 0;
}

/** The same words in the same order, whatever the spacing. */
export const sameText = (a: string, b: string) => normalizeCitation(a) === normalizeCitation(b);

export interface DiffPart {
  /** `delete`: only in the document; `insert`: only in the official text. */
  type: 'equal' | 'insert' | 'delete';
  text: string;
}

// Past this many cells the table costs more than the diff is worth; the
// texts are then shown as one replacement.
const MAX_DIFF_CELLS = 400_000;

/**
 * A word diff from the document's text to the official one. Words are compared
 * as written, punctuation included: an official text is quoted exactly.
 */
export function diffWords(current: string, official: string): DiffPart[] {
  const a = current.split(/\s+/).filter(Boolean);
  const b = official.split(/\s+/).filter(Boolean);
  const parts: DiffPart[] = [];
  const push = (type: DiffPart['type'], word: string) => {
    const last = parts[parts.length - 1];
    if (last?.type === type) last.text += ` ${word}`;
    else parts.push({ type, text: word });
  };

  if (a.length * b.length > MAX_DIFF_CELLS) {
    a.forEach((w) => push('delete', w));
    b.forEach((w) => push('insert', w));
    return parts;
  }

  // Longest common subsequence, filled from the end so the walk runs forwards.
  const width = b.length + 1;
  const lcs = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i * width + j] =
        a[i] === b[j] ? lcs[(i + 1) * width + j + 1] + 1 : Math.max(lcs[(i + 1) * width + j], lcs[i * width + j + 1]);
    }
  }
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      push('equal', a[i]);
      i++;
      j++;
    } else if (lcs[(i + 1) * width + j] >= lcs[i * width + j + 1]) {
      push('delete', a[i++]);
    } else {
      push('insert', b[j++]);
    }
  }
  while (i < a.length) push('delete', a[i++]);
  while (j < b.length) push('insert', b[j++]);
  return parts;
}
