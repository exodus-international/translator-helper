import assert from 'node:assert/strict';
import test from 'node:test';
import type { PassageResult } from '@/domain/bible/bible.types';
import { scriptureRanges } from './passages';
import { prepareScripture } from './scripture.service';

const ok = (ref: string, rendered: string, english: string): PassageResult => ({
  ref,
  status: 'ok',
  rendered,
  verses: [{ id: 'X.1.1', chapter: 1, verse: 1, text: `[${rendered}]` }],
  source: { text: english },
  notes: [],
});

const POOR = 'Blessed are the poor in spirit, for theirs is the kingdom of heaven.';
const PRAY = 'Is any one among you suffering? Let him pray. Is any cheerful? Let him sing praise.';
const BIBLE = new Map<string, PassageResult>([
  ['Matthew 5:3', ok('Matthew 5:3', 'Mt 5,3', POOR)],
  ['James 5:13', ok('James 5:13', 'Jak 5,13', PRAY)],
  ['Psalm 13:1', { ref: 'Psalm 13:1', status: 'versification_unmapped', notes: [] }],
  ['At 5:30', { ref: 'At 5:30', status: 'unknown_book', notes: [] }],
]);

const texts = (source: string, reading: PassageResult | null | undefined, passages = BIBLE) =>
  scriptureRanges(source, { passages, reading }).map(({ from, to }) => source.slice(from, to));

const DAY = (tag: string) =>
  `---\ntitle: Day\nverse_tag: ${tag}\n---\n# A Reading from St. James\n\n*${PRAY}*\n\n# Reflection\n\nPray.`;

// Each document with the passage its verse_tag is, and what is Scripture in it.
const CASES: Array<[name: string, source: string, reading: PassageResult | null, scripture: string[]]> = [
  ['the day’s reading', DAY('James 5:13'), BIBLE.get('James 5:13')!, [`*${PRAY}*`]],
  ['a day’s reading of another passage', DAY('Matthew 5:3'), BIBLE.get('Matthew 5:3')!, []],
  ['a reading under its citation', `<span>Matthew 5:3</span>\n\n*${POOR}*\n\n# Next`, null, [`*${POOR}*`, 'Matthew 5:3']],
  ['a whole quotation', `He says, "${POOR}" (Matthew 5:3).`, null, [POOR, 'Matthew 5:3']],
  ['a quotation cut short', 'He says, "Blessed are the poor" (Matthew 5:3).', null, ['Matthew 5:3']],
  ['a passage the Bible can’t supply', `"${POOR}" (Psalm 13:1)`, null, []],
  ['a time of day', 'At 5:30 "we pray together".', null, []],
];

for (const [name, source, reading, scripture] of CASES) {
  test(`Scripture in ${name} is what the automatic translation takes out`, async () => {
    assert.deepEqual(texts(source, reading), scripture);

    const { content } = await prepareScripture(source, 'hr', async () => BIBLE);
    let left = source;
    for (const { from, to } of scriptureRanges(source, { passages: BIBLE, reading }).sort((a, b) => b.from - a.from)) {
      left = `${left.slice(0, from)}{{}}${left.slice(to)}`;
    }
    assert.equal(content.replace(/\{\{bible:\d+\}\}/g, '{{}}'), left);
  });
}

test('what the Bible has not answered for counts as Scripture', () => {
  assert.deepEqual(texts('"Blessed are the poor" (Matthew 5:3)', null, new Map()), ['Blessed are the poor', 'Matthew 5:3']);
  assert.deepEqual(texts(DAY('James 5:13'), undefined, new Map()), [`*${PRAY}*`]);
});
