/**
 * A standard translation rendered in the layout of the place it's used: the
 * entry holds the wording, each occurrence supplies the layout (the issue's
 * layout table). AI translation fills a `{{std:n}}` placeholder with it, and
 * the editor's "Use standard text" puts it over a translation's lines.
 *
 * Pure and free of server imports: the editor and AI translation share it.
 */

import { BREAK_TAG, emphasisOf, readLines, type LayoutOptions, type LineLayout } from './match-form';

/**
 * What to check after a render, each worth a warning:
 * - `lines-differ`: the text takes another number of lines than the
 *   occurrence, so what is below it is no longer in line with the source.
 * - `pause-moved`: a comment (a pause marker) had no place of its own, inside
 *   a line or on one the entry doesn't have, and was moved to the text's end.
 * - `breaks-lost`: a `<br>` had no line of the entry to end, and was left out.
 * - `formatting-differs`: the formatting inside the wording differs between
 *   the occurrence and the entry; the entry's is kept.
 */
export type LayoutNotice = 'lines-differ' | 'pause-moved' | 'breaks-lost' | 'formatting-differs';

const isBlank = (line: string) => line.trim() === '';
const isWording = (line: LineLayout) => !line.blank && line.text !== '';

/**
 * Lines with wording as `l`, the stanza breaks between them as `|`: "ll|l".
 * Several blank lines are one stanza break, as `stripLayout` keeps them.
 */
function shapeOf(blanks: boolean[]): string {
  let shape = '';
  for (const blank of blanks) {
    if (!blank) shape += 'l';
    else if (shape !== '' && !shape.endsWith('|')) shape += '|';
  }
  return shape.endsWith('|') ? shape.slice(0, -1) : shape;
}

/**
 * `target` (an entry's wording) in the layout of `occurrence` (the full raw
 * lines it covers: prefixes, wrapping emphasis, comments, hard breaks and the
 * stanza breaks between them included).
 *
 * When the occurrence's lines and stanzas have the shape of the entry's, line
 * i of the entry takes the place of the wording on line i, and everything else
 * on that line stays. An occurrence on one line keeps to one line, the entry's
 * lines joined with a space: a document is translated line for line, and an
 * extra line would put everything below it out of step. Otherwise the entry's
 * lines and stanzas are used, as `reflow` lays them out.
 *
 * `<br>`s inside a line divide it into the lines a reader sees: when the entry
 * has as many, each takes its place between them, on the same line.
 */
export function renderInLayout(
  occurrence: string,
  target: string,
  options?: LayoutOptions,
): { text: string; notices: LayoutNotice[] } {
  const lines = readLines(occurrence, options);
  const targetLines = target.split('\n');
  const wording = lines.filter(isWording);
  if (wording.length === 0) return { text: target, notices: [] };

  const notices: LayoutNotice[] = [];
  const targetShape = shapeOf(targetLines.map(isBlank));
  const stanzas = lines.filter((line) => line.blank || isWording(line));
  const sameShape = shapeOf(stanzas.map((line) => line.blank)) === targetShape;
  const samePhrases =
    shapeOf(stanzas.flatMap((line) => (line.blank ? [true] : phraseEnds(line.text).map(() => false)))) === targetShape;
  const targetWording = targetLines.filter((line) => !isBlank(line));
  let rendered: { text: string; moved: boolean };
  if (samePhrases) rendered = lineForLine(lines, onPhrases(wording, targetWording));
  else if (sameShape) rendered = lineForLine(lines, targetWording);
  else if (wording.length === 1) rendered = lineForLine(lines, [targetWording.join(' ')]);
  else rendered = reflow(lines, targetLines);

  if (rendered.text.split('\n').length !== lines.length) notices.push('lines-differ');
  if (rendered.moved) notices.push('pause-moved');
  if (breakTags(rendered.text) < breakTags(occurrence)) notices.push('breaks-lost');
  const inner = (raw: string) => emphasisOf(raw).join();
  if (inner(wording.map((line) => line.text.replace(COMMENT, '')).join('\n')) !== inner(target)) {
    notices.push('formatting-differs');
  }
  return { text: rendered.text, notices };
}

const join = (line: LineLayout, text: string) =>
  line.prefix + line.marker + line.lead + line.open + text + line.close + line.tail;

/** A comment inside a line's wording, which is on that line whole; one that spans lines is in their leads and tails. */
const COMMENT = /<!--(?:(?!<!--)[\s\S])*?-->/g;
const commentsIn = (text: string): string[] => text.match(COMMENT) ?? [];
const afterText = (comments: string[]) => comments.map((comment) => ` ${comment}`).join('');

const breakTags = (text: string) => text.replace(COMMENT, '').match(BREAK_TAG)?.length ?? 0;

/** What follows each phrase of a line's wording that `<br>`s divide: the break, or '' after the last. */
function phraseEnds(line: string): string[] {
  const text = line.replace(COMMENT, '');
  const ends: string[] = [];
  let at = 0;
  for (const { index, 0: tags } of text.matchAll(/(?:<br[ \t]*\/?>[ \t]*)+/gi)) {
    const phrase = text.slice(at, index);
    ends.push(phrase.slice(phrase.trimEnd().length) + tags);
    at = index + tags.length;
  }
  return [...ends, ''];
}

/** The entry's lines as the wording of each of `lines`, one for each phrase on it, the `<br>`s between them kept. */
function onPhrases(lines: LineLayout[], target: string[]): string[] {
  let next = 0;
  return lines.map((line) =>
    phraseEnds(line.text)
      .map((end) => target[next++] + end)
      .join(''),
  );
}

/**
 * Each of `wording` takes the place of the wording on its line. The comments
 * inside the lines go after the last: which of the new words they belong
 * between can't be known.
 */
function lineForLine(lines: LineLayout[], wording: string[]): { text: string; moved: boolean } {
  const moved = lines.flatMap((line) => commentsIn(line.text));
  let next = 0;
  const out = lines.map((line) => {
    if (!isWording(line)) return join(line, line.text);
    const text = wording[next++];
    return join(next === wording.length ? { ...line, close: line.close + afterText(moved) } : line, text);
  });
  return { text: out.join('\n'), moved: moved.length > 0 };
}

/** A hard break ending a line's tail (`<br>`, `\` or two or more spaces), or ''. */
function hardBreakIn(tail: string): string {
  const tag = /<br[ \t]*\/?>[ \t]*$/i.exec(tail);
  if (tag) return tag[0];
  if (tail.endsWith('\\')) return '\\';
  let spaces = tail.length;
  while (spaces > 0 && (tail[spaces - 1] === ' ' || tail[spaces - 1] === '\t')) spaces--;
  return tail.length - spaces >= 2 ? tail.slice(spaces) : '';
}

/**
 * The hard break that ends every line of the occurrence a line of the same
 * paragraph follows, or '' when some don't have one. It is how the occurrence
 * breaks lines, not an extra tied to one line, so the entry's lines get it too.
 */
function hardBreakOf(lines: LineLayout[]): string {
  const breaks: string[] = [];
  let previous: LineLayout | undefined;
  for (const line of lines) {
    if (line.blank) previous = undefined;
    else if (isWording(line)) {
      if (previous) breaks.push(hardBreakIn(previous.tail));
      previous = line;
    }
  }
  return breaks.length > 0 && breaks.every((brk) => brk !== '') ? breaks[0] : '';
}

/**
 * The emphasis wrapping the occurrence, and whether it wraps each line or each
 * paragraph (one `*` opening on a paragraph's first line and closing on its
 * last, a single line included). Read from the first paragraph; when only some
 * lines are wrapped, none of the entry's are.
 */
function wrapperOf(lines: LineLayout[]): { open: string; close: string; each: 'line' | 'paragraph' } {
  const paragraph: LineLayout[] = [];
  for (const line of lines) {
    if (line.blank && paragraph.length > 0) break;
    if (isWording(line)) paragraph.push(line);
  }
  const first = paragraph[0];
  if (first.open !== '' && (paragraph.length === 1 || first.close === '')) {
    return { open: first.open, close: paragraph[paragraph.length - 1].close, each: 'paragraph' };
  }
  if (lines.every((line) => !isWording(line) || line.open !== '')) {
    return { open: first.open, close: first.close, each: 'line' };
  }
  return { open: '', close: '', each: 'line' };
}

/**
 * The comments in a line's lead or tail, the spaces around them dropped; ''
 * when it holds none. A comment spanning lines leaves a piece on each, so a
 * piece counts too.
 */
const extraIn = (layout: string) =>
  layout.includes('<!--') || layout.includes('-->') ? layout.replace(BREAK_TAG, '').trim() : '';

/**
 * A Markdown heading is one line: the entry's first stanza joined into one,
 * when the heading stands alone in the occurrence. With text right under it,
 * nothing says which of the entry's lines are the heading's, so only the first is.
 */
function headingOnOneLine(lines: LineLayout[], target: string[]): string[] {
  const under = lines[lines.findIndex(isWording) + 1];
  if (under && !under.blank) return target;
  const start = target.findIndex((line) => !isBlank(line));
  const length = target.slice(start).findIndex(isBlank);
  const end = length === -1 ? target.length : start + length;
  return [target.slice(start, end).join(' '), ...target.slice(end)];
}

/**
 * Different shapes: the entry's lines and stanzas, in the layout the
 * occurrence's lines share.
 * - The first line's prefix on every line. A list marker or heading goes on the
 *   first line only, the lines after a list marker indented by its width so
 *   they stay in the list item; a stanza break is the prefix without its trailing space
 *   (`>` in a blockquote).
 * - Wrapping emphasis as `wrapperOf` reads it, around each line or paragraph.
 * - The occurrence's hard break, when all its lines had one (`hardBreakOf`),
 *   after every line of a paragraph but its last.
 * - Comments at the end of the last line: no line of the entry is known to
 *   match a line of the occurrence, so `moved` says when any was elsewhere.
 *   Comments before the first line's wording stay there.
 */
function reflow(lines: LineLayout[], entryLines: string[]): { text: string; moved: boolean } {
  const wording = lines.filter(isWording);
  const first = wording[0];
  const last = wording[wording.length - 1];
  const isHeading = first.marker.startsWith('#');
  const target = isHeading ? headingOnOneLine(lines, entryLines) : entryLines;
  const continuation = first.prefix + (isHeading ? '' : ' '.repeat(first.marker.length));
  const stanzaBreak = continuation.trimEnd();
  const wrapper = wrapperOf(lines);
  const hardBreak = hardBreakOf(lines);

  const extras: string[] = [];
  for (const line of lines) {
    if (line.blank) continue;
    if (line !== first) extras.push(extraIn(line.lead));
    extras.push(...commentsIn(line.text));
    if (line !== last) extras.push(extraIn(line.tail.slice(0, line.tail.length - hardBreakIn(line.tail).length)));
  }
  const moved = extras.filter((extra) => extra !== '');
  const lastEnd = afterText(moved) + last.tail;

  let lastWording = target.length - 1;
  while (lastWording > 0 && isBlank(target[lastWording])) lastWording--;
  let started = false;
  const out = target.map((text, i) => {
    if (isBlank(text)) return stanzaBreak;
    const head = started ? continuation : first.prefix + first.marker + first.lead;
    started = true;
    const opensParagraph = i === 0 || isBlank(target[i - 1]);
    const endsParagraph = i === target.length - 1 || isBlank(target[i + 1]);
    const open = wrapper.each === 'line' || opensParagraph ? wrapper.open : '';
    const close = wrapper.each === 'line' || endsParagraph ? wrapper.close : '';
    const end = i === lastWording ? lastEnd : endsParagraph ? '' : hardBreak;
    return head + open + text + close + end;
  });
  return { text: out.join('\n'), moved: moved.length > 0 };
}
