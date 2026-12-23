import assert from 'node:assert/strict';
import test from 'node:test';
import type { PassageResult } from '@/domain/bible/bible.types';
import { citationKey, findCitations } from './citations';
import {
  applyToText,
  buildCheckItems,
  fixAllNotationEdits,
  missingVerseTagItem,
  needsAttention,
  notationEdit,
  quoteEdit,
  sourceOnlyCitations,
} from './scripture-check';
import { sourcePassage } from './numbering';

const ok = (ref: string, rendered: string, verses: string[]): PassageResult => ({
  ref,
  status: 'ok',
  rendered,
  verses: verses.map((text, i) => ({ id: `X.1.${i + 1}`, chapter: 1, verse: i + 1, text })),
  text: verses.join(' '),
  notes: [],
});

const RESULTS = new Map<string, PassageResult>([
  ['John 3:16', ok('John 3:16', 'Iv 3,16', ['Bog je tako ljubio svijet.'])],
  ['Iv 3,16', ok('Iv 3,16', 'Iv 3,16', ['Bog je tako ljubio svijet.'])],
  ['Ps 51,3-5', ok('Ps 51,3-5', 'Ps 51,5-7', ['wrong verses'])],
  ['Matej 4,19', ok('Matej 4,19', 'Mt 4,19', ['Hajdete za mnom.'])],
  ['Jak 2,1-4', ok('Jak 2,1-4', 'Jak 2,1-4', ['Braćo moja, vjeru u Gospodina imajte.', 'Jer ako uđe u vaš zbor čovjek.'])],
  ['Ps 13,1', { ref: 'Ps 13,1', status: 'versification_unmapped', notes: ['PSA 13 has no mapping yet.'] }],
  ['At 5:30', { ref: 'At 5:30', status: 'unknown_book', notes: [] }],
]);

function check(text: string, sourceRendered?: Map<string, PassageResult>) {
  return buildCheckItems({ text, citations: findCitations(text), results: RESULTS, sourceRendered });
}

test('an English citation is offered its target notation', () => {
  const [item] = check('Tekst.\nKako kaže John 3:16.');
  assert.equal(item.notation, 'fixable');
  assert.equal(item.line, 2);
  assert.deepEqual(notationEdit(item), { from: 17, to: 26, insert: 'Iv 3,16', expected: 'John 3:16' });
});

test('a citation already written as the target writes it is official', () => {
  const [item] = check('Kako kaže Iv 3,16.');
  assert.equal(item.notation, 'official');
  assert.equal(notationEdit(item), null);
  assert.equal(needsAttention(item), false);
});

test('a target citation that renumbers is flagged, not fixed, and offers no text', () => {
  const [item] = check('Ps 51,3-5: „nešto“');
  assert.equal(item.notation, 'check-numbering');
  assert.equal(item.quote, null);
  assert.deepEqual(fixAllNotationEdits([item]), []);
  assert.ok(notationEdit(item));
});

test('a target citation whose numbers hold is a notation fix, even in Fix all', () => {
  const [item] = check('— Matej 4,19');
  assert.equal(item.notation, 'fixable');
  assert.deepEqual(fixAllNotationEdits([item]), [{ from: 2, to: 12, insert: 'Mt 4,19', expected: 'Matej 4,19' }]);
});

test('the source vouches for a target citation it renders the same way', () => {
  const source = new Map([[citationKey('Ps 51,3-5'), ok('Psalm 51:1-3', 'Ps 51,3-5', ['Smiluj mi se, Bože.'])]]);
  const [item] = check('Ps 51,3-5', source);
  assert.equal(item.notation, 'official');
  assert.equal(item.officialText, 'Smiluj mi se, Bože.');
});

test('what the Bible cannot supply is listed with its reason; what is not a reference is dropped', () => {
  const items = check('Usp. Ps 13,1. At 5:30 molimo.');
  assert.equal(items.length, 1);
  assert.equal(items[0].notation, 'unresolved');
  assert.equal(items[0].status, 'versification_unmapped');
  assert.deepEqual(items[0].notes, ['PSA 13 has no mapping yet.']);
});

test('a quotation is compared with the official text', () => {
  const text = 'Iv 3,16: „Bog je toliko ljubio svijet.“';
  const [item] = check(text);
  assert.ok(item.quote);
  assert.equal(item.quote.matches, false);
  assert.ok(item.quote.similarity > 0.7 && item.quote.similarity < 1);
  assert.deepEqual(
    item.quote.diff.filter((p) => p.type !== 'equal'),
    [
      { type: 'delete', text: 'toliko' },
      { type: 'insert', text: 'tako' },
    ],
  );
  const edit = quoteEdit(item)!;
  assert.equal(text.slice(0, edit.from) + edit.insert + text.slice(edit.to), 'Iv 3,16: „Bog je tako ljubio svijet.“');
  assert.equal(needsAttention(item), true);
});

test('a matching quotation needs nothing', () => {
  const [item] = check('„Bog je tako ljubio   svijet.“ (Iv 3,16)');
  assert.equal(item.quote?.matches, true);
  assert.equal(quoteEdit(item), null);
  assert.equal(needsAttention(item), false);
});

test('fix all touches English citations only', () => {
  const items = check('John 3:16 i Iv 3,16 i John 3:16');
  assert.deepEqual(
    fixAllNotationEdits(items).map((e) => [e.from, e.insert]),
    [
      [0, 'Iv 3,16'],
      [22, 'Iv 3,16'],
    ],
  );
});

test('the source passages the translation never cites', () => {
  const source = new Map<string, PassageResult>([
    ['John 3:16', ok('John 3:16', 'Iv 3,16', ['x'])],
    ['Psalm 46:10', ok('Psalm 46:10', 'Ps 46,11', ['y'])],
    ['Psalm 13:1', { ref: 'Psalm 13:1', status: 'versification_unmapped', notes: [] }],
  ]);
  assert.deepEqual(sourceOnlyCitations(source, check('Iv 3,16')), [{ ref: 'Psalm 46:10', rendered: 'Ps 46,11' }]);
});

test('verse_tag is checked against the main reading, under whatever heading it has', () => {
  const text = [
    '---',
    'verse_tag: Jak 2,1-4',
    '---',
    '',
    '# Uvod',
    '',
    '*Danas razmišljamo o vjeri.*',
    '',
    '# Čitanje iz Poslanice svetoga Jakova',
    '',
    '*Braćo moja, vjeru u Gospodina imajte.',
    'Jer ako uđe u naš zbor čovjek.*',
    '',
    '# Razmatranje',
  ].join('\n');
  const [item] = check(text);
  assert.equal(item.citation.text, 'Jak 2,1-4');
  assert.equal(item.quote?.kind, 'reading');
  assert.equal(item.quote?.matches, false);
  assert.deepEqual(
    item.quote?.diff.filter((p) => p.type !== 'equal'),
    [
      { type: 'delete', text: 'naš' },
      { type: 'insert', text: 'vaš' },
    ],
  );
  const edit = quoteEdit(item)!;
  assert.equal(text.slice(edit.from, edit.to), '*Braćo moja, vjeru u Gospodina imajte.\nJer ako uđe u naš zbor čovjek.*');
  assert.equal(edit.insert, '*Braćo moja, vjeru u Gospodina imajte.\nJer ako uđe u vaš zbor čovjek.*');
});

test('verse_tag with no reading like its passage, among several, quotes nothing', () => {
  const [item] = check('---\nverse_tag: Jak 2,1-4\n---\n\n# Uvod\n\n*Nešto sasvim drugo.*\n\n# Molitva\n\n*Gospodine, pomozi nam.*\n');
  assert.equal(item.quote, null);
});

test("verse_tag over the day's only reading, from another passage, is flagged", () => {
  const [item] = check('---\nverse_tag: Jak 2,1-4\n---\n\n# Čitanje\n\n*Na početku bijaše Riječ i Riječ bijaše u Boga.*\n');
  assert.equal(item!.notation, 'official');
  assert.equal(item!.quote?.otherPassage, true);
  assert.equal(quoteEdit(item!), null);
  assert.ok(needsAttention(item!));
});

const ROMANS = ok('Romans 8:35-39', 'Rim 8,35-39', ['Tko će nas rastaviti od ljubavi Kristove?', 'Ali u svemu tome nadmoćno pobjeđujemo.']);
const DAY = (tag: string) =>
  [
    '---',
    'title: Pobjednički život',
    tag,
    'day: 29',
    '---',
    '',
    '# Čitanje iz Poslanice svetoga Pavla apostola Rimljanima',
    '',
    '*Tko će nas rastaviti od ljubavi Kristove?',
    'Ali u svemu tome slavno pobjeđujemo.*',
    '',
  ].join('\n');

test("a translation with an empty verse_tag has its reading checked against the source's passage", () => {
  const text = DAY('verse_tag:');
  const item = missingVerseTagItem(text, ROMANS)!;
  assert.equal(item.notation, 'missing-tag');
  assert.equal(item.line, 3);
  assert.equal(needsAttention(item), true);
  assert.equal(item.quote?.kind, 'reading');
  assert.deepEqual(
    item.quote?.diff.filter((p) => p.type !== 'equal'),
    [
      { type: 'delete', text: 'slavno' },
      { type: 'insert', text: 'nadmoćno' },
    ],
  );
  assert.deepEqual(notationEdit(item), { from: 29, to: 39, insert: 'verse_tag: Rim 8,35-39', expected: 'verse_tag:' });
  assert.deepEqual(fixAllNotationEdits([item]), []);
  assert.deepEqual(sourceOnlyCitations(new Map([['Romans 8:35-39', ROMANS]]), [item]), []);
});

test('the verse_tag is written inside the quotes it has, or added when the line is missing', () => {
  const quoted = DAY('verse_tag: ""');
  const edit = notationEdit(missingVerseTagItem(quoted, ROMANS)!)!;
  assert.equal(edit.insert, 'verse_tag: "Rim 8,35-39"');
  assert.equal(quoted.slice(edit.from, edit.to), 'verse_tag: ""');

  const none = DAY('hero: x');
  const added = notationEdit(missingVerseTagItem(none, ROMANS)!)!;
  assert.equal(added.from, added.to);
  assert.equal(none.slice(0, added.from) + added.insert + none.slice(added.to), DAY('hero: x').replace('day: 29\n', 'day: 29\nverse_tag: Rim 8,35-39\n'));
});

test('a translation that has its verse_tag, or a passage the Bible lacks, adds nothing', () => {
  assert.equal(missingVerseTagItem(DAY('verse_tag: Rim 8,35-39'), ROMANS), null);
  assert.equal(missingVerseTagItem(DAY('verse_tag:'), null), null);
  assert.equal(missingVerseTagItem(DAY('verse_tag:'), { ref: 'Romans 8:35-39', status: 'out_of_range', notes: [] }), null);
  assert.equal(missingVerseTagItem('# Čitanje\n\n*Tekst.*\n', ROMANS), null);
});

test('edits made in a string skip text that has changed since', () => {
  const edits = [
    { from: 0, to: 3, insert: 'One', expected: 'one' },
    { from: 4, to: 7, insert: 'Two', expected: 'xxx' },
    { from: 8, to: 13, insert: 'Three', expected: 'three' },
  ];
  assert.deepEqual(applyToText('one two three', edits), { text: 'One two Three', applied: 2 });
});

test('replacing a reading with the official text keeps its paragraphs and <br> line breaks', () => {
  const paragraphs = `<span style="display:block;">Jak 2,1-4</span>

*Braćo moja, vjeru u Gospoda imajte.*

*Jer ako uđe u vaš zbor čovjek.*
`;
  const [item] = check(paragraphs);
  assert.equal(item.quote?.kind, 'reading');
  assert.equal(quoteEdit(item)!.insert, '*Braćo moja, vjeru u Gospodina imajte.*\n\n*Jer ako uđe u vaš zbor čovjek.*');

  const stanza = `<span style="display:block;">Jak 2,1-4</span>

*Braćo moja, vjeru u Gospoda imajte. <br>
Jer ako uđe u vaš zbor čovjek.*
`;
  const [broken] = check(stanza);
  assert.equal(quoteEdit(broken)!.insert, '*Braćo moja, vjeru u Gospodina imajte. <br>\nJer ako uđe u vaš zbor čovjek.*');
});

test('a Slovak verse_tag is written with the book name, and the body keeps the abbreviation', () => {
  const passage: PassageResult = { ...ok('Matúš 4,18-22', 'Mt 4,18–22', ['Keď kráčal popri Galilejskom mori.']), tag: 'Matúš 4,18-22' };
  const results = new Map([
    ['Matúš 4,18-22', passage],
    ['Mt 4,18–22', { ...passage, ref: 'Mt 4,18–22' }],
  ]);
  const run = (text: string) => buildCheckItems({ text, citations: findCitations(text), results });
  const [tag, body] = run('---\nverse_tag: Matúš 4,18-22\n---\n\nPozri Mt 4,18–22.\n');
  assert.equal(tag!.notation, 'official');
  assert.equal(body!.notation, 'official');
  const [abbreviated] = run('---\nverse_tag: Mt 4,18–22\n---\n');
  assert.equal(abbreviated!.notation, 'fixable');
  assert.equal(notationEdit(abbreviated!)?.insert, 'Matúš 4,18-22');
  const missing = missingVerseTagItem('---\nverse_tag:\n---\n', passage);
  assert.equal(missing?.fix?.insert, 'verse_tag: Matúš 4,18-22');
});

test("a verse_tag naming other verses than the source's is flagged, offered the source's, and kept out of Fix all", () => {
  const at = (ids: string[]) => ids.map((id) => ({ id, chapter: Number(id.split('.')[1]), verse: Number(id.split('.')[2]), text: id }));
  const sourceTag: PassageResult = {
    ref: 'Matthew 9:35-10:1, 5a, 6-8',
    status: 'ok',
    rendered: 'Mt 9,35-10,1.5a.6-8',
    verses: at(['MAT.9.35', 'MAT.9.36', 'MAT.9.37', 'MAT.9.38', 'MAT.10.1', 'MAT.10.5', 'MAT.10.6', 'MAT.10.7', 'MAT.10.8']),
    notes: [],
  };
  const wrong = 'Mt 9,5-8.35-38; 10,1';
  const sameVerses = 'Mt 9,35-38; 10,1.5-8';
  const results = new Map<string, PassageResult>([
    [wrong, { ...sourceTag, ref: wrong, rendered: wrong, verses: at(['MAT.9.5', 'MAT.9.6', 'MAT.9.7', 'MAT.9.8', 'MAT.9.35', 'MAT.9.36', 'MAT.9.37', 'MAT.9.38', 'MAT.10.1']) }],
    [sameVerses, { ...sourceTag, ref: sameVerses, rendered: sameVerses }],
    ['Mt 9,35-10,1.5a.6-8', sourceTag],
  ]);
  const run = (tag: string) => {
    const text = `---\nverse_tag: ${tag}\n---\n`;
    return buildCheckItems({ text, citations: findCitations(text), results, sourceTag })[0]!;
  };

  const other = run(wrong);
  assert.equal(other.notation, 'other-tag');
  assert.equal(other.rendered, 'Mt 9,35-10,1.5a.6-8');
  assert.equal(notationEdit(other)?.insert, 'Mt 9,35-10,1.5a.6-8');
  assert.ok(needsAttention(other));
  assert.deepEqual(fixAllNotationEdits([other]), []);

  const same = run(sameVerses);
  assert.equal(same.notation, 'fixable');
  assert.equal(notationEdit(same)?.insert, 'Mt 9,35-10,1.5a.6-8');

  assert.equal(run('Mt 9,35-10,1.5a.6-8').notation, 'official');
});

test('a citation the two numberings read apart is checked as the passage its quotation is', () => {
  const rsv = ok('Ps 51,3-6', 'Ps 51,5-8', ['Grešan se rodih.']);
  const native = ok('Ps 51,3-6', 'Ps 51,3-6', ['Smiluj mi se, Bože, po milosrđu svojem.']);
  const results = new Map<string, PassageResult>([['Ps 51,3-6', { ...rsv, native }]]);
  const run = (text: string) => buildCheckItems({ text, citations: findCitations(text), results })[0]!;

  const quoted = run('„Smiluj mi se, Bože, po milosrđu svojem.“ (Ps 51,3-6)');
  assert.equal(quoted.notation, 'official');
  assert.equal(quoted.quote?.matches, true);

  const bare = run('Vidi Ps 51,3-6.');
  assert.equal(bare.notation, 'check-numbering');
  assert.equal(bare.rendered, 'Ps 51,5-8');
  assert.deepEqual(bare.notes, ["In the Bible's own numbering it is Ps 51,3-6."]);
});

test('a reading that is another passage is flagged, and its text is not offered to replace it', () => {
  const text = `<span>Jak 2,1-4</span>\n\n*Na početku bijaše Riječ i Riječ bijaše u Boga i Bog bijaše Riječ.*\n`;
  const [item] = check(text);
  assert.equal(item!.quote?.otherPassage, true);
  assert.equal(quoteEdit(item!), null);
  assert.ok(needsAttention(item!));

  const part = check('„Braćo moja, vjeru u Gospodina“ (Jak 2,1-4)')[0]!;
  assert.equal(part.quote?.otherPassage, false);
  assert.ok(quoteEdit(part));
});

test("a source verse_tag only the target's own numbering can read is that reading, with nothing quoted", () => {
  const native = ok('Joel 4:1', 'Jl 4,1', ['Jer gle, u dane one.']);
  const result: PassageResult = { ref: 'Joel 4:1', status: 'out_of_range', notes: [], native };
  const text = '---\nverse_tag: Joel 4:1\n---\n';
  assert.equal(sourcePassage(text, findCitations(text)[0]!, result)?.rendered, 'Jl 4,1');
});

test("a verse_tag naming the reading the source's quotation rejected is not the source's", () => {
  const psalm = (rendered: string, first: number, text: string, english: string): PassageResult => ({
    ref: 'Ps 51,3-6',
    status: 'ok',
    rendered,
    verses: [0, 1, 2, 3].map((i) => ({ id: `PSA.51.${first + i}`, chapter: 51, verse: first + i, text: i ? '' : text })),
    text,
    source: { text: english },
    notes: [],
  });
  const rsv = psalm('Ps 51,5-8', 5, 'Grešan se rodih, u grijehu me zače majka.', 'Behold, I was brought forth in iniquity.');
  const native = psalm('Ps 51,3-6', 3, 'Smiluj mi se, Bože, po milosrđu svojem.', 'Have mercy on me, O God.');
  const source = '---\nverse_tag: Psalm 51:3-6\n---\n\n# A Reading\n\n*Behold, I was brought forth in iniquity.*\n';
  const sourceTag = sourcePassage(source, findCitations(source)[0]!, { ...rsv, native })!;

  const text = '---\nverse_tag: Ps 51,3-6\n---\n\n# Čitanje\n\n*Smiluj mi se, Bože, po milosrđu svojem.*\n';
  const results = new Map([['Ps 51,3-6', { ...rsv, native }]]);
  const [item] = buildCheckItems({ text, citations: findCitations(text), results, sourceTag });
  assert.equal(item!.notation, 'other-tag');
  assert.equal(item!.rendered, 'Ps 51,5-8');
});
