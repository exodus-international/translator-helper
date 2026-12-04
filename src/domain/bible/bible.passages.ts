import { parseReference, type ParsedPassage, type VerseRange } from './lib/reference';
import { referenceFormat, renderReference, tagStyle, type Segment } from './lib/render';
import { mapVerse, type Address } from './lib/versification';
import type { BibleIndex, IndexTranslation, VerseRow } from './bible.index';
import {
  DEFAULT_INCLUDE,
  type Include,
  type PassageResult,
  type PassageStatus,
  type ReferenceCheck,
  type VerseDto,
} from './bible.types';

/**
 * Resolves references written against the source (RSV-CE) into a target
 * translation. Every miss is reported as a status, never papered over with a
 * guess: a wrong verse is worse than no verse. Port of bible-api
 * src/api/passages.ts.
 */

/** Longest passage one reference may ask for: Ps 119 is 176 verses, a whole Gospel is not a citation. */
const MAX_VERSES_PER_REF = 300;

/**
 * Verses a caller may still read, shared by every reference of one request so
 * that many references cannot add up to the whole Bible. Charged before any
 * chapter is read, whether or not the reference then resolves.
 */
export class VerseBudget {
  /** Set once a reference did not fit: the caller may send it again in a request of its own. */
  refused = false;

  constructor(public remaining: number) {}

  take(verses: number) {
    if (verses > this.remaining) {
      this.refused = true;
      throw new Miss('out_of_range', 'Too many verses in one request.');
    }
    this.remaining -= verses;
  }
}

class Miss {
  constructor(
    public status: Exclude<PassageStatus, 'ok' | 'partial'>,
    public note?: string,
    /** Refused for its size, not for what it names: no other reading of it is tried. */
    public tooLarge = false,
  ) {}
}

interface Passage {
  book: string;
  verses: VerseDto[];
  rendered: string;
  /** As a `verse_tag` writes it, where the language writes tags its own way ("Matúš 4,18-22"). */
  tag: string;
  notes: string[];
  /** Notes that explain the result without anything requested missing. */
  remarks: string[];
}

export function unknownLanguage(ref: string, key: string): PassageResult {
  return { ref, status: 'unknown_language', notes: [`No Bible translation for '${key}'.`] };
}

export async function resolvePassage(
  index: BibleIndex,
  ref: string,
  target: IndexTranslation,
  include: Include = DEFAULT_INCLUDE,
  // One reference may be read twice (RSV-CE and the target's own numbering), each with its source side.
  budget: VerseBudget = new VerseBudget(MAX_VERSES_PER_REF * 4),
): Promise<PassageResult> {
  const source = index.source;
  if (!source) return { ref, status: 'unknown_language', notes: ['No source Bible (RSV-CE) has been imported.'] };
  const parsed = parseReference(ref, {
    singleChapter: (book) => index.sourceVerses.get(index.resolveBook(book, target) ?? '')?.size === 1,
  });
  if (!parsed) return { ref, status: 'unparseable', translation: target.code, notes: ['Not a Bible reference.'] };

  const main = await read(index, ref, parsed, target, include, budget, 'source');
  if (
    !include.native ||
    target.id === source.id ||
    main.result.status === 'unknown_book' ||
    main.tooLarge ||
    budget.refused
  ) {
    return main.result;
  }
  const own = await read(index, ref, parsed, target, include, budget, 'target');
  const resolved = (r: PassageResult) => r.status === 'ok' || r.status === 'partial';
  if (!resolved(own.result) || (resolved(main.result) && own.ids === main.ids)) return main.result;
  return { ...main.result, native: own.result };
}

/**
 * Reads the parsed reference in the target. `source` numbering is RSV-CE's,
 * mapped onto the target's through its declared versification; `target`
 * numbering takes the numbers as the target Bible prints them, as a lectionary
 * in that numbering does ("Ps 51,3-6" for the verses RSV-CE numbers 51:1-4),
 * and finds the RSV-CE side by mapping back.
 */
async function read(
  index: BibleIndex,
  ref: string,
  parsed: ParsedPassage[],
  target: IndexTranslation,
  include: Include,
  budget: VerseBudget,
  numbering: 'source' | 'target',
): Promise<{ result: PassageResult; ids: string; tooLarge?: boolean }> {
  const source = index.source!;
  const withSource = include.source && target.id !== source.id;
  const passages: Passage[] = [];
  const sources: Passage[] = [];
  let firstBook: string | undefined;
  let length = 0;
  // Chapters read in the target's numbering, across every book of the reference.
  const chapters = { read: 0 };
  try {
    for (const p of parsed) {
      const usfm = index.resolveBook(p.book, target);
      if (!usfm) throw new Miss('unknown_book', `Unrecognised book '${p.book}'.`);
      firstBook ??= usfm;
      if (numbering === 'source') {
        const addresses = expand(index.sourceVerses.get(usfm), source, usfm, p.ranges);
        length += addresses.addresses.length;
        if (length > MAX_VERSES_PER_REF) throw tooLong();
        budget.take(addresses.addresses.length * (withSource ? 2 : 1));
        passages.push(await fetchPassage(index, usfm, addresses, target));
        if (withSource) sources.push(await fetchPassage(index, usfm, addresses, source));
      } else {
        const book = index.findBook(target, usfm);
        if (!book) throw new Miss('book_not_in_translation', `${target.code} does not contain ${usfm}.`);
        // Charged before any chapter is read, from what the ranges name; what they turn out to hold is charged after.
        const expected = expectedVerses(index.sourceVerses.get(usfm), p.ranges, book.chapterCount, book.chapterVerseCounts);
        if (length + expected > MAX_VERSES_PER_REF) throw tooLong();
        budget.take(expected * (withSource ? 2 : 1));
        const loaded = await chaptersOf(index, book.id, book.chapterCount, p.ranges, chapters);
        const numbers = new Map([...loaded].map(([c, rows]) => [c, [...rows.keys()]]));
        const addresses = expand(numbers, target, usfm, p.ranges);
        length += addresses.addresses.length;
        if (length > MAX_VERSES_PER_REF) throw tooLong();
        budget.take(Math.max(0, addresses.addresses.length - expected) * (withSource ? 2 : 1));
        const passage = await fetchPassage(index, usfm, addresses, target, { own: true, loaded });
        passages.push(passage);
        if (withSource) {
          const back = sourceAddresses(index, usfm, target, passage.verses);
          if (back) sources.push(await fetchPassage(index, usfm, back, source));
        }
      }
    }
  } catch (err) {
    if (!(err instanceof Miss)) throw err;
    const result: PassageResult = {
      ref,
      status: err.status,
      translation: target.code,
      ...(firstBook && { book: firstBook }),
      notes: err.note ? [err.note] : [],
    };
    return { result, ids: '', tooLarge: err.tooLarge };
  }

  const notes = passages.flatMap((p) => p.notes);
  const result: PassageResult = {
    ref,
    status: notes.length ? 'partial' : 'ok',
    translation: target.code,
    book: passages[0]!.book,
    notes: [...notes, ...passages.flatMap((p) => p.remarks)],
  };
  Object.assign(result, view(passages, target, include));
  if (include.source) {
    // Read in the target's numbering, a passage with no RSV-CE counterpart (an unmapped chapter) has no source side.
    if (target.id === source.id) result.source = view(passages, target, include);
    else if (sources.length) result.source = view(sources, source, include);
  }
  return { result, ids: passages.flatMap((p) => p.verses.map((v) => v.id)).join(' ') };
}

const tooLong = () =>
  new Miss('out_of_range', `The passage covers more than ${MAX_VERSES_PER_REF} verses; cite a shorter one.`, true);

/** Most chapters one reference may read in the target's own numbering ("Gen 1-3"), across all its books. */
const MAX_CHAPTERS_PER_REF = 30;

/**
 * How many verses the ranges name, before the target's chapters are read:
 * verse numbers where given, and RSV-CE's count for a whole chapter or the
 * rest of one (the target's, for a chapter RSV-CE lacks). The target's
 * numbering may differ by a verse or two.
 */
function expectedVerses(
  source: Map<number, number[]> | undefined,
  ranges: VerseRange[],
  chapterCount: number,
  targetCounts: number[],
): number {
  let n = 0;
  for (const r of ranges) {
    const last = Math.min(r.toChapter, chapterCount, r.fromChapter + MAX_CHAPTERS_PER_REF);
    for (let c = r.fromChapter; c <= last; c++) {
      const count = source?.get(c)?.length ?? targetCounts[c - 1] ?? 0;
      const from = c === r.fromChapter && r.fromVerse !== null ? r.fromVerse : 1;
      const to = c === r.toChapter && r.toVerse !== null ? r.toVerse : count;
      n += Math.max(0, to - from + 1);
    }
  }
  return n;
}

/** The target chapters the ranges cover, as the target prints them. */
async function chaptersOf(
  index: BibleIndex,
  bookId: string,
  chapterCount: number,
  ranges: VerseRange[],
  counted: { read: number },
): Promise<Map<number, Map<number, VerseRow>>> {
  const wanted = new Set<number>();
  for (const r of ranges) {
    for (let c = r.fromChapter; c <= Math.min(r.toChapter, chapterCount); c++) {
      wanted.add(c);
      if (counted.read + wanted.size > MAX_CHAPTERS_PER_REF) throw tooLong();
    }
  }
  counted.read += wanted.size;
  const out = new Map<number, Map<number, VerseRow>>();
  for (const c of [...wanted].sort((a, b) => a - b)) {
    const rows = await index.chapterText(bookId, c);
    if (rows.size) out.set(c, rows);
  }
  return out;
}

/**
 * The RSV-CE verses that map onto the target's: the source side of a passage
 * read in the target's numbering. Null when there are none, as in a chapter
 * whose numbering has no mapping.
 */
function sourceAddresses(
  index: BibleIndex,
  usfm: string,
  target: IndexTranslation,
  verses: VerseDto[],
): SourceAddresses | null {
  if (!index.isDeclared(target, usfm)) return null;
  const rows = index.mappingRows(target, usfm);
  const wanted = new Set<number>();
  for (const v of verses) for (let n = v.verse; n <= (v.verse_end ?? v.verse); n++) wanted.add(v.chapter * 10000 + n);
  const chapters = new Set(verses.map((v) => v.chapter));
  for (const r of rows) if (chapters.has(r.dstChapter)) chapters.add(r.srcChapter);
  const out: SourceAddresses = { addresses: [], wholeChapters: new Set(), notes: [] };
  for (const c of [...chapters].sort((a, b) => a - b)) {
    for (const v of index.sourceVerses.get(usfm)?.get(c) ?? []) {
      const m = mapVerse(rows, c, v);
      if (m && wanted.has(m.chapter * 10000 + m.verse)) out.addresses.push({ chapter: c, verse: v });
    }
  }
  return out.addresses.length ? out : null;
}

/** Checks a reference against the source only: no target, no text. */
export async function validateReference(
  index: BibleIndex,
  ref: string,
  budget?: VerseBudget,
): Promise<ReferenceCheck> {
  if (!index.source) return { ref, status: 'unknown_language', notes: ['No source Bible (RSV-CE) has been imported.'] };
  const r = await resolvePassage(index, ref, index.source, { text: false, verses: false, rendered: true, source: false, native: false }, budget);
  return {
    ref,
    status: r.status,
    ...(r.book && { book: r.book }),
    ...(r.rendered && { normalized: r.rendered }),
    notes: r.notes,
  };
}

function view(passages: Passage[], tr: IndexTranslation, include: Include) {
  const verses = passages.flatMap((p) => p.verses);
  const rendered = passages.map((p) => p.rendered).join(referenceFormat(tr.language).segmentSep);
  const tag = passages.map((p) => p.tag).join(tagStyle(tr.language).format.segmentSep);
  return {
    ...(include.rendered && { rendered }),
    ...(include.rendered && tag !== rendered && { tag }),
    ...(include.text && { text: verses.map((v) => v.text).join(' ') }),
    ...(include.verses && { verses }),
  };
}

// ---------------------------------------------------------------------------

/** A verse a reference cites, with the part of it cited at either end of a range ("27a"). */
type Cited = Address & { startPart?: string; endPart?: string };

interface SourceAddresses {
  addresses: Cited[];
  /** Source chapters requested without verses ("Ps 23"). */
  wholeChapters: Set<number>;
  notes: string[];
}

/** Expands parsed ranges into the verses they cover, given a translation's verse numbers. */
function expand(
  chapters: Map<number, number[]> | undefined,
  tr: IndexTranslation,
  usfm: string,
  ranges: VerseRange[],
): SourceAddresses {
  if (!chapters?.size) throw new Miss('out_of_range', `${usfm} is not in ${tr.code}.`);
  const lastChapter = Math.max(...chapters.keys());
  const seen = new Set<number>();
  const out: SourceAddresses = { addresses: [], wholeChapters: new Set(), notes: [] };

  for (const r of ranges) {
    for (let c = r.fromChapter; c <= r.toChapter; c++) {
      if (c > lastChapter) {
        out.notes.push(`${usfm} ${c === r.toChapter ? c : `${c}-${r.toChapter}`} is not in ${tr.code}.`);
        break;
      }
      const verses = chapters.get(c) ?? [];
      const from = c === r.fromChapter ? (r.fromVerse ?? 1) : 1;
      const to = c === r.toChapter ? (r.toVerse ?? Infinity) : Infinity;
      // "Gen 1-2" cites whole chapters; "Gen 1:1-2:3" cites verses, chapter 1 among them.
      if (r.fromVerse === null && r.toVerse === null) out.wholeChapters.add(c);
      const present = verses.filter((v) => v >= from && v <= to);
      if (to !== Infinity) {
        const missing = rangesOf(numbersBetween(from, Math.min(to, from + 500)).filter((v) => !verses.includes(v)));
        if (missing.length) out.notes.push(`${usfm} ${c}:${missing.map(formatRun).join(',')} is not in ${tr.code}.`);
      }
      for (const v of present) {
        const key = c * 10000 + v;
        if (seen.has(key)) continue;
        seen.add(key);
        // A part cited alone ("49b") starts the verse as well as ending it, so no range runs into it.
        const alone = r.fromChapter === r.toChapter && r.fromVerse === r.toVerse;
        const startPart = c === r.fromChapter && v === r.fromVerse ? (r.fromPart ?? (alone ? r.toPart : undefined)) : undefined;
        const endPart = c === r.toChapter && v === r.toVerse ? r.toPart : undefined;
        out.addresses.push({ chapter: c, verse: v, ...(startPart && { startPart }), ...(endPart && { endPart }) });
      }
    }
  }
  if (out.addresses.length === 0) throw new Miss('out_of_range', out.notes.join(' ') || `Nothing to resolve in ${usfm}.`);
  out.addresses.sort((a, b) => a.chapter - b.chapter || a.verse - b.verse);
  return out;
}

/**
 * The target's verses for the addresses. `own`: the addresses are already in
 * the target's numbering (no versification needed); `loaded` holds chapters
 * already read.
 */
async function fetchPassage(
  index: BibleIndex,
  usfm: string,
  src: SourceAddresses,
  tr: IndexTranslation,
  { own = false, loaded }: { own?: boolean; loaded?: Map<number, Map<number, VerseRow>> } = {},
): Promise<Passage> {
  const source = index.source!;
  const book = index.findBook(tr, usfm);
  if (!book) throw new Miss('book_not_in_translation', `${tr.code} does not contain ${usfm}.`);
  if (!own && !index.isDeclared(tr, usfm)) {
    throw new Miss('versification_unmapped', `No versification has been declared for ${usfm} in ${tr.code}.`);
  }

  const rows = own || tr.id === source.id ? [] : index.mappingRows(tr, usfm);
  const unmapped = new Set<number>();
  const mapped: Array<Cited & { whole: boolean }> = [];
  for (const a of src.addresses) {
    const m = mapVerse(rows, a.chapter, a.verse);
    if (m) mapped.push({ ...a, ...m, whole: src.wholeChapters.has(a.chapter) });
    else unmapped.add(a.chapter);
  }
  if (unmapped.size) {
    throw new Miss(
      'versification_unmapped',
      `${usfm} ${[...unmapped].join(', ')} ${unmapped.size > 1 ? 'are' : 'is'} numbered differently in ${tr.code} and has no mapping yet.`,
    );
  }

  const chapters = new Map<number, Map<number, VerseRow>>();
  for (const c of new Set(mapped.map((a) => a.chapter))) {
    chapters.set(c, loaded?.get(c) ?? (await index.chapterText(book.id, c)));
  }

  const verses: VerseDto[] = [];
  const missing: Address[] = [];
  const merged: VerseDto[] = [];
  const seen = new Set<number>();
  const parts: Parts = new Map();
  for (const a of mapped) {
    const key = a.chapter * 10000 + a.verse;
    if (seen.has(key)) continue;
    seen.add(key);
    const row = chapters.get(a.chapter)!.get(a.verse);
    if (!row) {
      missing.push(a);
      continue;
    }
    const last = verses[verses.length - 1];
    if (last && last.chapter === a.chapter && last.verse === row.verse) continue; // rest of a merged row
    const dto: VerseDto = { id: `${usfm}.${a.chapter}.${row.verse}`, chapter: a.chapter, verse: row.verse, text: row.text };
    // A part of a verse ("27a") is kept only where the target prints the verse on its own.
    if ((a.startPart || a.endPart) && !row.verse_end) parts.set(key, { start: a.startPart, end: a.endPart });
    if (row.verse_end) {
      dto.id += `-${row.verse_end}`;
      dto.verse_end = row.verse_end;
      merged.push(dto);
    }
    verses.push(dto);
  }
  if (verses.length === 0) throw new Miss('out_of_range', `${usfm} ${formatAddresses(missing)} is not in ${tr.code}.`);

  const notes = [...src.notes];
  if (missing.length) notes.push(`${usfm} ${formatAddresses(missing)} is not in ${tr.code}.`);
  for (const v of merged) {
    for (let n = v.verse; n <= v.verse_end!; n++) {
      if (seen.has(v.chapter * 10000 + n)) continue;
      notes.push(`${tr.code} prints ${usfm} ${v.chapter}:${v.verse}-${v.verse_end} as one verse; returned as one block.`);
      break;
    }
  }

  // Whole chapters stay whole when every verse of the target chapter came from a whole source chapter.
  const whole = new Set<number>();
  const remarks: string[] = [];
  const uncovered: Address[] = [];
  for (const [c, text] of chapters) {
    if (!mapped.filter((a) => a.chapter === c).every((a) => a.whole)) continue;
    const left = [...text.keys()].filter((v) => !seen.has(c * 10000 + v));
    if (left.length === 0) whole.add(c);
    else uncovered.push(...left.map((verse) => ({ chapter: c, verse })));
  }
  // A whole source chapter that leaves target verses out (a numbered psalm title).
  if (uncovered.length) {
    remarks.push(`${tr.code} ${usfm} ${formatAddresses(uncovered)} has no counterpart in ${source.code} and is not included.`);
  }
  const cited = segments(verses, chapters, whole, parts);
  const singleChapter = index.sourceVerses.get(usfm)?.size === 1;
  const tag = tagStyle(tr.language);
  return {
    book: usfm,
    verses,
    rendered: renderReference(book.abbreviation, cited, referenceFormat(tr.language), singleChapter),
    tag: renderReference(tag.names[usfm] ?? book.abbreviation, cited, tag.format, singleChapter),
    notes,
    remarks,
  };
}

/** The parts of verses cited ("27a"), by `chapter * 10000 + verse`. */
type Parts = Map<number, { start?: string; end?: string }>;

/**
 * Groups verses into citation segments; a gap made only of verses the chapter
 * lacks does not split a range, and a part of a verse ends or starts one. A
 * run from the end of one chapter into the start of the next is one range
 * ("9,35-10,1"), as lectionaries cite it.
 */
function segments(
  verses: VerseDto[],
  chapters: Map<number, Map<number, VerseRow>>,
  whole: Set<number>,
  parts: Parts = new Map(),
): Segment[] {
  const out: Segment[] = [];
  // The chapter a segment has reached: its own, or the one its last range ran into.
  const reached = (s: Segment) => s.ranges.reduce((c, r) => r.toChapter ?? c, s.chapter);
  for (const v of verses) {
    let seg = out[out.length - 1];
    if (whole.has(v.chapter)) {
      if (seg && seg.ranges.length === 0 && (seg.toChapter ?? seg.chapter) === v.chapter) continue;
      if (seg && seg.ranges.length === 0 && (seg.toChapter ?? seg.chapter) === v.chapter - 1) seg.toChapter = v.chapter;
      else out.push({ chapter: v.chapter, ranges: [] });
      continue;
    }
    const existing = chapters.get(v.chapter)!;
    const to = v.verse_end ?? v.verse;
    const part = parts.get(v.chapter * 10000 + v.verse);
    if (seg && seg.ranges.length > 0 && reached(seg) === v.chapter - 1) {
      // "9,35-10,1": a run to the end of a chapter that goes on from the start of the next.
      const last = seg.ranges[seg.ranges.length - 1]!;
      const ended = [...(chapters.get(v.chapter - 1)?.keys() ?? [])].every((n) => n <= last.to);
      const started = [...existing.keys()].every((n) => n >= v.verse);
      if (ended && started && !last.toPart && !part?.start) {
        last.toChapter = v.chapter;
        last.to = to;
        if (part?.end) last.toPart = part.end;
        continue;
      }
    }
    if (!seg || reached(seg) !== v.chapter || seg.ranges.length === 0) {
      seg = { chapter: v.chapter, ranges: [] };
      out.push(seg);
    }
    const last = seg.ranges[seg.ranges.length - 1];
    if (last && !last.toPart && !part?.start && numbersBetween(last.to + 1, v.verse - 1).every((n) => !existing.has(n))) {
      last.to = to;
      if (part?.end) last.toPart = part.end;
    } else {
      seg.ranges.push({ from: v.verse, to, ...(part?.start && { fromPart: part.start }), ...(part?.end && { toPart: part.end }) });
    }
  }
  return out;
}

function numbersBetween(from: number, to: number): number[] {
  const out: number[] = [];
  for (let n = from; n <= to; n++) out.push(n);
  return out;
}

function rangesOf(numbers: number[]): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const n of numbers) {
    const last = out[out.length - 1];
    if (last && last[1] === n - 1) last[1] = n;
    else out.push([n, n]);
  }
  return out;
}

const formatRun = ([a, b]: [number, number]) => (a === b ? `${a}` : `${a}-${b}`);

function formatAddresses(addresses: Address[]): string {
  const byChapter = new Map<number, number[]>();
  for (const a of addresses) byChapter.set(a.chapter, [...(byChapter.get(a.chapter) ?? []), a.verse]);
  return [...byChapter].map(([c, vs]) => `${c}:${rangesOf(vs).map(formatRun).join(',')}`).join('; ');
}
