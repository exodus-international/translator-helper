import assert from 'node:assert/strict';
import test from 'node:test';
import type { PassageResult } from '@/domain/bible/bible.types';
import { applyToText } from '@/domain/scripture/scripture-check';
import { scriptureRanges } from '@/domain/scripture/passages';
import { GLORY_BE_HR, SIGN_OF_THE_CROSS_HR } from './fixtures/croatian';
import { sourceKeyOf } from './match-form';
import { buildStandardCheck } from './standard-translation.check';
import { prepareStandardTranslations } from './standard-translation.service';
import type { StandardTranslationMatch } from './standard-translation.repository';

let ids = 0;
function entry(
  sourceText: string,
  targetText: string,
  { project = null as string | null, fixedForm = false } = {},
): StandardTranslationMatch {
  return {
    id: `entry-${++ids}`,
    name: null,
    sourceText,
    sourceKey: sourceKeyOf(sourceText),
    targetText,
    fixedForm,
    sourceProjectId: project,
  };
}

const check = (source: string, translation: string, entries: StandardTranslationMatch[]) =>
  buildStandardCheck({ source, translation, entries });

/** The translation's text an item points at. */
const at = (translation: string, range: { from: number; to: number } | null) =>
  range && translation.slice(range.from, range.to);

const SIGN_OF_THE_CROSS_EN = 'In the name of the Father, and of the Son, and of the Holy Spirit. Amen.';
const GLORY_BE_EN =
  'Glory be to the Father, and to the Son, and to the Holy Spirit,\nas it was in the beginning, is now, and ever shall be, world without end. Amen.';

// The mockup's document (design 4): the Glory Be on lines 7–8, in a blockquote,
// each line in italics, the second with a pause marker.
const MORNING_EN = [
  '## Morning prayer',
  '',
  `*${SIGN_OF_THE_CROSS_EN}*`,
  '',
  'Begin with the Sign of the Cross.',
  '',
  '> *Glory be to the Father, and to the Son, and to the Holy Spirit,*',
  '> *as it was in the beginning, is now, and ever shall be, world without end. Amen.* <!-- pause-duration="10s" -->',
].join('\n');
const MORNING_HR = [
  '## Jutarnja molitva',
  '',
  `*${SIGN_OF_THE_CROSS_HR}*`,
  '',
  'Započni znakom križa.',
  '',
  '> *Slava Ocu i Sinu i Duhu Svetomu.*',
  '> *Kako je bilo na početku, tako i sada i vazda i u vijeke vjekova. Amen.* <!-- pause-duration="10s" -->',
].join('\n');

const gloryBe = () => entry(GLORY_BE_EN, GLORY_BE_HR);

// ─── Used ─────────────────────────────────────────────────

test('a verbatim entry the translation writes in another layout is used, its wording the range', () => {
  const source = `Begin.\n\n*${SIGN_OF_THE_CROSS_EN}*`;
  const translation = `Započni.\n\n> **„u ime Oca i Sina i Duha Svetoga. Amen.”**`;

  const [item] = check(source, translation, [entry(SIGN_OF_THE_CROSS_EN, SIGN_OF_THE_CROSS_HR)]);

  assert.equal(item.kind, 'verbatim');
  assert.equal(item.state, 'used');
  assert.equal(at(translation, item.range), 'u ime Oca i Sina i Duha Svetoga. Amen.');
  assert.deepEqual(item.source, { from: 9, to: 9 + SIGN_OF_THE_CROSS_EN.length, firstLine: 3, lastLine: 3 });
  assert.deepEqual([item.diff, item.changedWords, item.edit], [null, 0, null]);
});

test('a term the translation writes in another grammatical form is used', () => {
  const translation = 'Započni znakom križa.';

  const [item] = check('Begin with the Sign of the Cross.', translation, [entry('Sign of the Cross', 'znak križa')]);

  assert.equal(item.kind, 'term');
  assert.equal(item.state, 'used');
  assert.equal(at(translation, item.range), 'znakom križa');
});

// ─── Changed ──────────────────────────────────────────────

test('lines like the standard text are changed, with a word diff and how many words differ', () => {
  const items = check(MORNING_EN, MORNING_HR, [entry(SIGN_OF_THE_CROSS_EN, SIGN_OF_THE_CROSS_HR), gloryBe()]);

  const glory = items[1];
  assert.equal(glory.state, 'changed');
  assert.deepEqual([glory.source.firstLine, glory.source.lastLine], [7, 8]);
  assert.equal(
    at(MORNING_HR, glory.range),
    'Slava Ocu i Sinu i Duhu Svetomu.*\n> *Kako je bilo na početku, tako i sada i vazda i u vijeke vjekova. Amen.',
  );
  assert.deepEqual(glory.diff, [
    { type: 'equal', text: 'Slava Ocu i Sinu i Duhu Svetomu. Kako' },
    { type: 'delete', text: 'je bilo' },
    { type: 'insert', text: 'bijaše' },
    { type: 'equal', text: 'na početku, tako i sada i vazda i u vijeke vjekova. Amen.' },
  ]);
  // A word replaced counts once: "je bilo" for "bijaše" is two.
  assert.equal(glory.changedWords, 2);
});

test('the edit of a changed entry writes the standard text in, keeping each line’s layout', () => {
  const [, glory] = check(MORNING_EN, MORNING_HR, [entry(SIGN_OF_THE_CROSS_EN, SIGN_OF_THE_CROSS_HR), gloryBe()]);
  const { from, to, insert, expected } = glory.edit!;

  assert.equal(expected, MORNING_HR.split('\n').slice(6).join('\n'));
  assert.equal(
    insert,
    [
      '> *Slava Ocu i Sinu i Duhu Svetomu.*',
      '> *Kako bijaše na početku, tako i sada i vazda i u vijeke vjekova. Amen.* <!-- pause-duration="10s" -->',
    ].join('\n'),
  );
  const fixed = MORNING_HR.slice(0, from) + insert + MORNING_HR.slice(to);
  assert.equal(check(MORNING_EN, fixed, [gloryBe()])[0].state, 'used');
});

test('an entry edited after the translation used it is changed', () => {
  const source = `*${SIGN_OF_THE_CROSS_EN}*`;
  const translation = `*${SIGN_OF_THE_CROSS_HR}*`;
  const before = entry(SIGN_OF_THE_CROSS_EN, SIGN_OF_THE_CROSS_HR);
  const edited = { ...before, targetText: 'U ime Oca, Sina i Duha Svetoga. Amen.' };

  assert.equal(check(source, translation, [before])[0].state, 'used');
  const [item] = check(source, translation, [edited]);
  assert.equal(item.state, 'changed');
  assert.equal(item.changedWords, 2);
  assert.equal(item.edit?.insert, '*U ime Oca, Sina i Duha Svetoga. Amen.*');
});

test('a changed entry inside a sentence has no edit', () => {
  const source = 'Pray: "Jesus, I trust in you."';
  const translation = 'Moli: „Isuse, ja se uzdam u tebe.”';

  const [item] = check(source, translation, [entry('Jesus, I trust in you.', 'Isuse, uzdam se u tebe.')]);

  assert.equal(item.state, 'changed');
  assert.equal(item.edit, null);
});

test('a term is never changed: a line without it is missing, however like it', () => {
  // Its words, but not together: no form of the term, and similar enough for a verbatim entry to be changed.
  const [item] = check('Begin with the Sign of the Cross.', 'Znak i križa.', [
    entry('Sign of the Cross', 'znak križa'),
  ]);

  assert.equal(item.state, 'missing');
});

test('the number of an ordinal is wording, in a list or out of it', () => {
  const lent = [entry('Third Sunday of Lent', '3. neděle postní')];
  for (const [source, start] of [
    ['Third Sunday of Lent', ''],
    ['> *Third Sunday of Lent*', '> '],
    ['1. Third Sunday of Lent', '1. '],
  ]) {
    assert.equal(check(source, `${start}3. neděle postní`, lent)[0].state, 'used');

    const [other] = check(source, `${start}2. neděle postní`, lent);
    assert.equal(other.state, 'changed');
    assert.equal(other.edit?.insert, `${start}3. neděle postní`);
  }
});

test('a draft AI translation filled in on the source’s lines is used', () => {
  const drafts: Array<[source: string, draft: string, entry: StandardTranslationMatch]> = [
    ['We start Exodus\n90 today.', 'Počinjemo {{std:1}} danas.', entry('Exodus 90', 'Exodus 90', { fixedForm: true })],
    ['We all go to Holy\nMass.', 'Svi idemo na {{std:1}}.', entry('Holy Mass', 'misu', { fixedForm: true })],
    ['We go to Holy\nMass, all of us.', 'Idemo na {{std:1}}, svi mi.', entry('Holy Mass', 'misu', { fixedForm: true })],
    ['### Morning Prayer', '{{std:1}}', entry('Morning Prayer', 'Ranní\nmodlitba')],
  ];
  for (const [source, draft, standard] of drafts) {
    const { content } = prepareStandardTranslations(source, [standard], { original: source }).restore(draft);
    assert.deepEqual(check(source, content, [standard]).map((item) => item.state), ['used'], content);
  }
});

const PRAYER_EN = ['Our Father, who art in heaven,', 'hallowed be thy name;', 'thy kingdom come,', 'thy will be done.'];
const PRAYER_CS = ['Otče náš, jenž jsi na nebesích,', 'posvěť se jméno tvé;', 'přijď království tvé,', 'buď vůle tvá.'];
const pairs = (lines: string[]) => `${lines.slice(0, 2).join(' ')}\n${lines.slice(2).join(' ')}`;
const PRAYER_LAYOUTS: Array<[name: string, entryBreak: string, source: string]> = [
  ['4 lines, the entry 4', '\n', PRAYER_EN.join('\n')],
  ['1 line, the entry 4', '\n', PRAYER_EN.join(' ')],
  ['4 lines, the entry 1', ' ', PRAYER_EN.join('\n')],
  ['2 lines, the entry 4', '\n', pairs(PRAYER_EN)],
  ['1 line with a pause marker inside, the entry 4', '\n', pairs(PRAYER_EN).replace('\n', ' <!-- pause --> ')],
  ['4 lines ending in <br>, the entry 4', '\n', PRAYER_EN.join('<br>\n')],
  ['1 line divided by <br>, the entry 4', '\n', PRAYER_EN.join('<br>')],
  ['1 line divided by <br>, the entry 1', ' ', PRAYER_EN.join('<br>')],
];
for (const [name, lineBreak, prayer] of PRAYER_LAYOUTS) {
  test(`a prayer on ${name}: the AI draft is used, and Apply keeps the line count or says so`, () => {
    const ourFather = entry(PRAYER_EN.join(lineBreak), PRAYER_CS.join(lineBreak));
    const entries = [ourFather, entry('Hail Mary', 'Zdrávas Maria')];
    const source = `${prayer}\n\nHail Mary`;
    const prepared = prepareStandardTranslations(source, entries, { original: source });
    const draft = prepared.restore(prepared.content).content;
    assert.deepEqual(check(source, draft, entries).map((item) => item.state), ['used', 'used']);

    const edited = draft.replace('království', 'kralovství');
    const [item] = check(source, edited, entries);
    assert.equal(item.state, 'changed');
    const applied = applyToText(edited, [item.edit!]).text;
    assert.deepEqual(check(source, applied, entries).map((again) => again.state), ['used', 'used']);
    if (applied.split('\n').length !== edited.split('\n').length) assert.ok(item.editNotices.includes('lines-differ'));
  });
}

test('Apply says when it changes the number of lines', () => {
  const ourFather = entry(PRAYER_EN.join('\n'), PRAYER_CS.join('\n'));
  const [item] = check(PRAYER_EN.join('\n'), `${pairs(PRAYER_CS).replace('království', 'kralovství')}`, [ourFather]);

  assert.equal(item.edit?.insert, PRAYER_CS.join('\n'));
  assert.deepEqual(item.editNotices, ['lines-differ']);
});

// ─── Missing ──────────────────────────────────────────────

test('lines with other text are missing', () => {
  const [item] = check(MORNING_EN, MORNING_HR.replace('Slava Ocu', 'Hvala Bogu').replace(/Kako.*Amen\./, 'Amen.'), [
    gloryBe(),
  ]);

  assert.equal(item.state, 'missing');
  assert.deepEqual([item.range, item.diff, item.changedWords, item.edit], [null, null, 0, null]);
});

test('the standard wording inside a longer word is not the entry', () => {
  const [item] = check('Amen.', 'Amenovanje.', [entry('Amen.', 'Amen')]);

  assert.equal(item.state, 'missing');
});

test('a translation shorter than the source is checked on what is left of the lines', () => {
  const source = 'Glory be to the Father,\nand to the Son.\n\nAmen.';
  const entries = [entry('Glory be to the Father,\nand to the Son.', 'Slava Ocu\ni Sinu.'), entry('Amen.', 'Amen.')];

  const [joined, amen] = check(source, 'Slava Ocu i Sinu.', entries);

  assert.equal(joined.state, 'used');
  assert.equal(amen.state, 'missing');
});

// ─── Other line counts ────────────────────────────────────

const HEADING = entry('Evening prayer', 'Večernja molitva');
const TWO_EN = 'Glory be to the Father, and to the Son,\nand to the Holy Spirit. Amen.';
const ONE_EN = TWO_EN.replace('\n', ' ');
const THREE_EN = 'Glory be to the Father,\nand to the Son,\nand to the Holy Spirit. Amen.';
const TWO_HR = 'Slava Ocu i Sinu\ni Duhu Svetomu. Amen.';
const THREE_HR = 'Slava Ocu\ni Sinu\ni Duhu Svetomu. Amen.';
const doc = (prayer: string, heading: string, after = '\n') => `Intro.\n\n${prayer}\n${after}## ${heading}`;

function apply(source: string, translation: string, entries: StandardTranslationMatch[]): string {
  const edits = check(source, translation, entries).flatMap((item) => item.edit ?? []);
  return applyToText(translation, edits).text;
}
const states = (source: string, translation: string, entries: StandardTranslationMatch[]) =>
  check(source, translation, entries).map((item) => item.state);

// The prayer's lines in the source, the entry's two sides, and how the counts compare.
const COUNTS: Array<[name: string, source: string, entrySource: string, target: string]> = [
  ['2 lines, the entry 3', TWO_EN, TWO_EN, THREE_HR],
  ['1 line, the entry 3', ONE_EN, ONE_EN, THREE_HR],
  ['1 line, both sides of the entry 2', ONE_EN, TWO_EN, TWO_HR],
  ['3 lines, the entry 2', THREE_EN, THREE_EN, TWO_HR],
  ['1 line, the entry two stanzas', ONE_EN, ONE_EN, 'Slava Ocu i Sinu\n\ni Duhu Svetomu. Amen.'],
];

for (const [name, prayer, entrySource, target] of COUNTS) {
  // With a blank line after the prayer, and with the next line right below it.
  for (const after of ['\n', '']) {
    const source = doc(prayer, 'Evening prayer', after);
    const right = doc(target, 'Večernja molitva', after);
    const entries = [entry(entrySource, target), HEADING];
    const where = `the source on ${name}${after ? '' : ', text right below'}`;

    test(`${where}: the standard text is used, and so is the entry below it`, () => {
      assert.deepEqual(states(source, right, entries), ['used', 'used']);
      assert.equal(apply(source, right, entries), right);
    });

    test(`${where}: a changed text is replaced whole, once, however often it is applied`, () => {
      const wrong = right.replace('Svetomu', 'Presvetomu');

      assert.deepEqual(states(source, wrong, entries), ['changed', 'used']);
      const applied = apply(source, wrong, entries);
      assert.equal(applied, right);
      assert.equal(apply(source, applied, entries), right);
      assert.deepEqual(states(source, applied, entries), ['used', 'used']);
    });
  }
}

test('an entry rewritten on fewer lines replaces all the lines of its old text', () => {
  const source = doc(TWO_EN, 'Evening prayer');
  const entries = [entry(TWO_EN, 'Slava Ocu i Sinu\ni Duhu Presvetomu. Amen.'), HEADING];

  assert.equal(
    apply(source, doc(THREE_HR, 'Večernja molitva'), entries),
    doc('Slava Ocu i Sinu\ni Duhu Presvetomu. Amen.', 'Večernja molitva'),
  );
});

test('blank lines that make up for a shorter text leave what is below in its place', () => {
  const source = doc(TWO_EN, 'Evening prayer');
  const translation = doc(`${TWO_HR.replace('\n', ' ')}\n`, 'Večernja molitva');

  assert.deepEqual(states(source, translation, [entry(TWO_EN, TWO_HR), HEADING]), ['used', 'used']);
});

test('the same text further down is another occurrence, not a longer first one', () => {
  const source = `${ONE_EN}\n\n${ONE_EN}`;

  assert.deepEqual(states(source, `Drugo.\n\n${THREE_HR}`, [entry(ONE_EN, THREE_HR)]), ['missing', 'used']);
});

test('every entry of a draft AI translation has just filled in is used', () => {
  const source = [
    `> *${ONE_EN}*`,
    `*${SIGN_OF_THE_CROSS_EN}*`,
    `${THREE_EN} <!-- pause-duration="10s" -->`,
    '## Evening prayer',
    TWO_EN,
    '- Amen.',
  ].join('\n\n');
  for (const target of [ONE_EN.toUpperCase(), TWO_HR, THREE_HR, 'Slava Ocu\n\ni Sinu\ni Duhu Svetomu. Amen.']) {
    const entries = [entry(ONE_EN, target), entry(SIGN_OF_THE_CROSS_EN, SIGN_OF_THE_CROSS_HR), HEADING, entry('Amen.', 'Amen.')];
    const { content, restore } = prepareStandardTranslations(source, entries, { original: source });

    assert.deepEqual(new Set(states(source, restore(content).content, entries)), new Set(['used']), target);
  }
});

// ─── A translation out of step with the source ────────────

const DAY_EN = `# Prayer\n\nLet us begin today together.\n\n${TWO_EN}\n\nSome closing words for the men.\n\n${SIGN_OF_THE_CROSS_EN}\n\nPray the Hail Mary for your brothers.`;
const DAY_HR = `# Molitva\n\nZapočnimo danas zajedno.\n\n${TWO_HR}\n\nNekoliko završnih riječi za muškarce.\n\n${SIGN_OF_THE_CROSS_HR}\n\nMolite Zdravo Mariju za svoju braću.`;
const DAY = [entry(TWO_EN, TWO_HR), entry(SIGN_OF_THE_CROSS_EN, SIGN_OF_THE_CROSS_HR), entry('Hail Mary', 'Zdravo Marija')];
const OUT_OF_STEP: Array<[string, string]> = [
  ['a blank line more', DAY_HR.replace('Započnimo', '\nZapočnimo')],
  ['a blank line less', DAY_HR.replace('Molitva\n\n', 'Molitva\n')],
  ['a paragraph split in two', DAY_HR.replace('završnih riječi', 'riječi.\n\nZavršnih')],
  ['a paragraph more', DAY_HR.replace('Nekoliko', 'Danas je blagdan.\n\nNekoliko')],
  ['a paragraph missing', DAY_HR.replace('Započnimo danas zajedno.\n\n', '')],
];
for (const [name, translation] of OUT_OF_STEP) {
  test(`${name} above them leaves the standard texts below found`, () => {
    assert.deepEqual(states(DAY_EN, translation, DAY), ['used', 'used', 'used']);
    // And one written differently is replaced where it is, the rest untouched.
    const wrong = translation.replace('Duha Svetoga', 'Duha Presvetoga');
    assert.deepEqual(states(DAY_EN, wrong, DAY), ['used', 'changed', 'used']);
    assert.equal(apply(DAY_EN, wrong, DAY), translation);
  });
}

for (const [sourceText, targetText, above] of [
  ['Glory be to the Father and to the Son.', 'Sláva Otci i Synu.', 'Read.'],
  ['Jesus, I trust in you.', 'Ježíši, důvěřuji ti.', 'Pray.'],
]) {
  for (const [layout, separator] of [
    ['line by line', '\n'],
    ['with blank lines', '\n\n'],
  ]) {
    test(`a line of another length above and a paragraph more below don’t hide "${targetText}", ${layout}`, () => {
      const source = ['Intro', above, sourceText, '- Call your anchor.'].join(separator);
      const translation = [
        'Úvod',
        'Dnes si v klidu přečti celou kapitolu knihy Exodus a přemýšlej o ní s bratry.',
        targetText,
        'Tady je dodatek pro bratry.',
        '- Zavolej kotvě.',
      ].join(separator);

      const [item] = check(source, translation, [entry(sourceText, targetText)]);

      assert.equal(item.state, 'used');
      assert.equal(at(translation, item.range), targetText);
    });
  }
}

test('an item says which lines of the translation it is on', () => {
  const [glory] = check(DAY_EN, DAY_HR.replace('Započnimo', '\nZapočnimo'), DAY);

  assert.deepEqual([glory.source.firstLine, glory.source.lastLine, glory.lines], [5, 6, { first: 6, last: 7 }]);
});

test('a standard text left out is missing, not taken from its neighbours', () => {
  const without = DAY_HR.replace(`${SIGN_OF_THE_CROSS_HR}\n\n`, '').replace('Započnimo', '\nZapočnimo');

  assert.deepEqual(states(DAY_EN, without, DAY), ['used', 'missing', 'used']);
});

test('a term in the second half of a paragraph split in two is used', () => {
  const translation = 'Dugo smo šutjeli i slušali jedni druge ovoga jutra.\n\nMolite sada Zdravo Mariju.\n\nMir s vama.';

  const source = 'We were silent for long and listened to each other this morning. Now pray the Hail Mary.\n\nPeace be with you.';
  assert.deepEqual(states(source, translation, [DAY[2]]), ['used']);
});

// ─── Occurrences ──────────────────────────────────────────

test('each occurrence is an item of its own, in source order, matched to its own place', () => {
  const source = 'Say "Hail Mary" and "Hail Mary".\n\nAmen.\n\nPray.\n\nAmen.';
  const translation = 'Reci „Zdravo Marijo” i „Zdravo Marijo”.\n\nAmen.\n\nMoli.\n\nMoli opet.';

  const items = check(source, translation, [entry('Amen.', 'Amen.'), entry('Hail Mary', 'Zdravo Marijo')]);

  assert.deepEqual(
    items.map((item) => [item.source.firstLine, item.state, item.range?.from ?? null]),
    [
      [1, 'used', 6],
      [1, 'used', 24],
      [3, 'used', 41],
      [7, 'missing', null],
    ],
  );
});

test('the frontmatter of neither text is looked at, and line numbers count it', () => {
  const source = '---\ntitle: Glory Be\n---\nGlory Be';
  const translation = '---\ntitle: Slava\n---\nHvala';

  const items = check(source, translation, [entry('Glory Be', 'Slava')]);

  assert.equal(items.length, 1);
  assert.deepEqual([items[0].source.firstLine, items[0].state], [4, 'missing']);
  // The source's line 2 is in the translation's frontmatter.
  assert.equal(check('Intro.\nGlory Be', translation, [entry('Glory Be', 'Slava')])[0].state, 'missing');
});

test('a project’s entry is checked over the general one with the same source', () => {
  const general = entry('Glory Be', 'Slava');
  const own = entry('Glory Be', 'Slava Ocu', { project: 'exodus-90' });

  const items = check('Glory Be', 'Slava Ocu', [general, own]);

  assert.deepEqual(items.map((item) => [item.entry.id, item.state]), [[own.id, 'used']]);
});

// ─── Performance ──────────────────────────────────────────

// The editor checks documents of up to 300,000 characters against dictionaries
// of 2,000 entries. Re-reading the lines, re-searching them or comparing their
// words for every occurrence would be quadratic on a long line full of
// occurrences; the budgets are far above the linear work and far below that.
const words = Array.from({ length: 300 }, (_, i) => `word${i}`);
const dictionary = Array.from({ length: 2_000 }, (_, i) => {
  const text = Array.from({ length: 4 + (i % 8) }, (_, k) => words[(i * 3 + k * 7) % 300]).join(' ');
  return entry(`${text}.`, `${text.toUpperCase()}.`);
});
/** Each entry as a line of its own; the translation has every third one changed and every fifth one dropped. */
const lines = Array.from({ length: 6_000 }, (_, i) => dictionary[i % 2_000].sourceText);
const LARGE: Array<[string, string, string, StandardTranslationMatch[], number]> = [
  [
    '2,000 entries on lines of their own',
    lines.join('\n\n'),
    lines
      .map((line, i) =>
        i % 5 === 0 ? 'Molite.' : i % 3 === 0 ? line.toUpperCase().replace(/ \S+/, ' OTHER') : line.toUpperCase(),
      )
      .join('\n\n'),
    dictionary,
    3_000,
  ],
  [
    'one long line full of terms',
    'say Amen and '.repeat(23_000),
    'reci Amen i '.repeat(25_000),
    [entry('Amen', 'Amen')],
    1_000,
  ],
  [
    // Each term entry once read the whole line again: about 8 s.
    'one long line using 2,000 different terms',
    Array.from({ length: 6_000 }, (_, i) => `with word${i % 2_000} more${i % 2_000} and`).join(' '),
    Array.from({ length: 20_000 }, (_, i) => `s nečim ${i} i`).join(' '),
    Array.from({ length: 2_000 }, (_, i) => entry(`word${i} more${i}`, `cilj${i} riječ${i}`)),
    1_000,
  ],
  [
    'one long line full of fixed forms the translation lacks',
    'say Amen and '.repeat(23_000),
    'reci nešto i '.repeat(23_000),
    [entry('Amen', 'Amen', { fixedForm: true })],
    1_000,
  ],
];

for (const [name, source, translation, entries, budget] of LARGE) {
  test(`checks ${name} in time`, () => {
    const started = performance.now();
    const items = check(source, translation, entries);
    const took = performance.now() - started;

    assert.ok(items.length > 1_000, `${items.length} items`);
    assert.ok(took < budget, `took ${Math.round(took)} ms`);
  });
}

// ─── Scripture ────────────────────────────────────────────

test('an entry that matches a cited verse is not checked there, but still is elsewhere', () => {
  const beatitude = 'Blessed are the poor in spirit, for theirs is the kingdom of heaven.';
  const official = 'Blago siromasima duhom: njihovo je kraljevstvo nebesko!';
  const standard = 'Blaženi siromašni duhom, jer je njihovo kraljevstvo nebesko.';
  const source = `---\ntitle: Day 5\n---\n<span>Matthew 5:3</span>\n\n*${beatitude}*\n\n# Prayer\n\n${beatitude}`;
  const translation = `---\ntitle: Dan 5\n---\n<span>Mt 5,3</span>\n\n*${official}*\n\n# Molitva\n\n${standard}`;
  const passage: PassageResult = {
    ref: 'Matthew 5:3',
    status: 'ok',
    rendered: 'Mt 5,3',
    source: { text: beatitude },
    notes: [],
  };
  const entries = [entry(beatitude, standard)];

  const items = buildStandardCheck({
    source,
    translation,
    entries,
    scripture: scriptureRanges(source, { passages: new Map([['Matthew 5:3', passage]]), reading: null }),
  });

  assert.deepEqual(
    items.map((item) => [item.source.firstLine, item.state]),
    [[10, 'used']],
  );
});
