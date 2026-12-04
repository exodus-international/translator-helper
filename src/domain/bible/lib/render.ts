/**
 * Renders a resolved reference as a citation in the target language's
 * convention ("Iv 3,16-17", not "John 3:16-17"). Pure.
 */

import { TAG_NAMES } from './abbreviations'

export interface ReferenceFormat {
  bookSep: string
  chapterVerseSep: string
  verseRangeSep: string
  /** Between the ends of a range that crosses chapters: "Mt 9,35–10,1". */
  chapterRangeSep: string
  rangeListSep: string
  segmentSep: string
}

const ENGLISH: ReferenceFormat = {
  bookSep: ' ',
  chapterVerseSep: ':',
  verseRangeSep: '-',
  chapterRangeSep: '-',
  rangeListSep: ', ',
  segmentSep: '; ',
}
const CONTINENTAL: ReferenceFormat = { ...ENGLISH, chapterVerseSep: ',', rangeListSep: '.' }
const EN_DASH: ReferenceFormat = { ...CONTINENTAL, verseRangeSep: '–', chapterRangeSep: '–' }

// As each team writes citations: "Mt 7,21.24-27" (hr, de, cs, sl), "Mt 9,35–10,1.6-8"
// (hu), "Rim 10,9–18" (sk), "Mt 9,35–10,1.5a.6–8" (pl). Languages not listed cite
// as English does ("Matteüs 9:35–10:1, 5a, 6-8" in nl, "Mato 4:18-22" in lt).
const REFERENCE_FORMATS: Record<string, ReferenceFormat> = {
  en: ENGLISH,
  hr: CONTINENTAL,
  de: CONTINENTAL,
  hu: { ...CONTINENTAL, chapterRangeSep: '–' },
  sl: CONTINENTAL,
  cs: CONTINENTAL,
  sk: EN_DASH,
  pl: EN_DASH,
}

export function referenceFormat(language: string): ReferenceFormat {
  return REFERENCE_FORMATS[language] ?? ENGLISH
}

/**
 * How a language writes a `verse_tag`, where it differs from its citations:
 * Slovak writes the book's name and plain hyphens there ("Matúš 4,18-22").
 */
export interface TagStyle {
  format: ReferenceFormat
  /** The book's name in a tag, by public book id; its abbreviation when absent. */
  names: Record<string, string>
}

const TAG_FORMATS: Record<string, ReferenceFormat> = {
  sk: CONTINENTAL,
}

export function tagStyle(language: string): TagStyle {
  return { format: TAG_FORMATS[language] ?? referenceFormat(language), names: TAG_NAMES[language] ?? {} }
}

export interface Segment {
  chapter: number
  /** Last chapter of a run of whole chapters ("Gen 1-3"); only with empty ranges. */
  toChapter?: number
  /**
   * Empty = the whole chapter. `fromPart`/`toPart`: the part of a verse cited
   * ("1b-3", "25-27a"). `toChapter`: a range that runs into the next chapter
   * ("9,35-10,1"); the ranges after it are in that chapter.
   */
  ranges: Array<{ from: number; to: number; toChapter?: number; fromPart?: string; toPart?: string }>
}

const formatRange = (r: Segment['ranges'][number], f: ReferenceFormat) => {
  const start = `${r.from}${r.fromPart ?? ''}`
  if (r.toChapter !== undefined) return `${start}${f.chapterRangeSep}${r.toChapter}${f.chapterVerseSep}${r.to}${r.toPart ?? ''}`
  // "16a-16b" is two parts of one verse: a range all the same.
  const oneVerse = r.from === r.to && !(r.fromPart && r.toPart && r.fromPart !== r.toPart)
  return oneVerse ? `${r.from}${r.fromPart ?? r.toPart ?? ''}` : `${start}${f.verseRangeSep}${r.to}${r.toPart ?? ''}`
}

/** Books of one chapter are cited by verse alone: "Jude 5", not "Jude 1:5". */
export function renderReference(abbreviation: string, segments: Segment[], f: ReferenceFormat, singleChapter = false): string {
  const ranges = segments.flatMap((s) => s.ranges)
  // "Jude 1, 3" would read back as chapter 1, verse 3, so a list that opens with verse 1 keeps its chapter.
  const opensWithVerseOne = ranges.length > 1 && ranges[0]!.from === 1 && ranges[0]!.to === 1
  if (singleChapter && !opensWithVerseOne) {
    if (ranges.length === 0) return abbreviation
    return `${abbreviation}${f.bookSep}${ranges.map((r) => formatRange(r, f)).join(f.rangeListSep)}`
  }
  const parts = segments.map((s) => {
    if (s.ranges.length === 0) {
      return s.toChapter && s.toChapter !== s.chapter ? `${s.chapter}${f.verseRangeSep}${s.toChapter}` : `${s.chapter}`
    }
    const ranges = s.ranges.map((r) => formatRange(r, f))
    return `${s.chapter}${f.chapterVerseSep}${ranges.join(f.rangeListSep)}`
  })
  return `${abbreviation}${f.bookSep}${parts.join(f.segmentSep)}`
}
