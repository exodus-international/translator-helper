import { entryLabel } from '@/domain/standard-translation/entry-label';
import type { LayoutNotice } from '@/domain/standard-translation/layout';
import type { StandardCheckItem } from '@/domain/standard-translation/standard-translation.check';
import type { StandardTranslationMatch } from '@/domain/standard-translation/standard-translation.repository';

/** A row of the document panel's standard translations card. */
export type StandardRowItem = StandardCheckItem<StandardTranslationMatch>;

/**
 * How a row names its entry: a term by the wording the translation should
 * use, which is what the translator looks for in the text; anything else by
 * its name, or the start of its source.
 */
export function standardRowName(item: StandardRowItem): string {
  return item.kind === 'term' ? item.entry.targetText : entryLabel(item.entry);
}

function lineSpan(first: number, last: number): string {
  return first === last ? `line ${first}` : `lines ${first}–${last}`;
}

/** The line under a row's name: where the entry is, and what is wrong with it if anything is. */
export function standardRowDetail(item: StandardRowItem): string {
  const { firstLine, lastLine } = item.source;
  const lines = lineSpan(firstLine, lastLine);
  // Says where it was looked for: the same words elsewhere don't count.
  if (item.state === 'missing') return `In the source on ${lines}, not found at that place in the translation`;

  // The translation's own lines, where its numbers have moved away from the source's.
  const moved = item.lines && (item.lines.first !== firstLine || item.lines.last !== lastLine);
  const where = moved
    ? `Source ${lines}, translation ${lineSpan(item.lines!.first, item.lines!.last)}`
    : `${lines[0].toUpperCase()}${lines.slice(1)}`;
  if (item.state === 'used') return `${where} · ${item.kind}`;
  const words = item.changedWords;
  // Changed with no word to count: the words are the same, written differently.
  const differs = words === 0 ? 'written differently' : words === 1 ? '1 word differs' : `${words} words differ`;
  return `${where} · ${differs}`;
}

/** What to look at once the standard text is written in; the words themselves are in the diff. */
const TO_CHECK: Partial<Record<LayoutNotice, string>> = {
  'lines-differ': 'the number of lines changes, so check that the text below is still in line with the source',
  'pause-moved': 'a pause marker moves to the end of the text',
  'breaks-lost': 'a <br> is left out',
};

/** What writing the standard text in changes besides the words, as one sentence; null when nothing does. */
export function editWarning(notices: readonly LayoutNotice[]): string | null {
  const parts = [...new Set(notices)].flatMap((notice) => TO_CHECK[notice] ?? []);
  return parts.length > 0 ? `With the standard text, ${parts.join('; ')}.` : null;
}
