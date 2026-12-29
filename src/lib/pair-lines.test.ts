import assert from 'node:assert/strict';
import test from 'node:test';
import { pairLines } from './pair-lines';

const SOURCE = [
  '---',
  'title: Day 21',
  'caption: Lent',
  '---',
  '# Opening prayer',
  '',
  'Begin with the Sign of the Cross and a moment of silence.',
  '',
  '> *Glory be to the Father, and to the Son,*',
  '> *and to the Holy Spirit. Amen.*',
  '',
  'Today we walk with Moses into the desert. The people grumble, and the Lord gives them bread from heaven.',
  '',
  '- Read chapter 16 slowly.',
  '- Call your anchor before 21:00.',
  '',
  '## Closing',
  '',
  'Peace be with you.',
];
const TRANSLATION = [
  '---',
  'title: 21. dan',
  'caption: Korizma',
  '---',
  '# Uvodna molitva',
  '',
  'Započni znakom križa i trenutkom tišine.',
  '',
  '> *Slava Ocu i Sinu*',
  '> *i Duhu Svetomu. Amen.*',
  '',
  'Danas s Mojsijem ulazimo u pustinju. Narod mrmlja, a Gospodin mu daje kruh s neba.',
  '',
  '- Polako pročitaj poglavlje 16.',
  '- Nazovi svoje sidro prije 21:00.',
  '',
  '## Završetak',
  '',
  'Mir s vama.',
];

/** The translation's line for each source line with wording. */
function pairsOf(translation: string[], source = SOURCE) {
  const { toTranslation } = pairLines(source.join('\n'), translation.join('\n'));
  return source.flatMap((line, i) => (line ? [toTranslation[i + 1]] : []));
}
/** The lines `text` is on in the translation, for each line of TRANSLATION with wording; 0 when it is gone. */
const linesIn = (translation: string[]) =>
  TRANSLATION.flatMap((line, i) =>
    // The frontmatter opens and closes with the same line.
    line ? [(i === 3 ? translation.lastIndexOf(line) : translation.indexOf(line)) + 1] : [],
  );
const edited = (at: number, remove: number, ...insert: string[]) => TRANSLATION.toSpliced(at, remove, ...insert);

const DRIFTED: Array<[string, string[]]> = [
  ['line for line', TRANSLATION],
  ['a blank line more', edited(5, 0, '')],
  ['a blank line less', edited(5, 1)],
  ['a paragraph more', edited(6, 0, 'Napomena za braću u Hrvatskoj: danas se iznimno nalazimo u župnoj crkvi, a ne u dvorani, pola sata ranije.', '')],
  ['a paragraph less', edited(11, 2)],
  ['several of them', edited(11, 2).toSpliced(5, 0, '', '')],
  ['not finished', TRANSLATION.slice(0, 12)],
  ['no frontmatter', TRANSLATION.slice(4)],
];
for (const [name, translation] of DRIFTED) {
  test(`every line keeps its pair: ${name}`, () => {
    assert.deepEqual(pairsOf(translation), linesIn(translation));
  });
}

test('the pairs read the same from either side', () => {
  const { toTranslation, toSource } = pairLines(SOURCE.join('\n'), edited(5, 0, '', '').join('\n'));

  toTranslation.forEach((line, i) => line && assert.equal(toSource[line], i));
  toSource.forEach((line, i) => line && assert.equal(toTranslation[line], i));
});

test('between holds both halves of a paragraph split in two', () => {
  const translation = edited(11, 1, 'Danas s Mojsijem ulazimo u pustinju.', '', 'Narod mrmlja, a Gospodin mu daje kruh s neba.');
  const { between } = pairLines(SOURCE.join('\n'), translation.join('\n'));

  assert.deepEqual(between(12, 12), { first: 12, last: 14 });
  assert.deepEqual(between(14, 14), { first: 16, last: 16 });
});

test('between is null where nothing is written', () => {
  const source = SOURCE.join('\n');

  assert.equal(pairLines(source, edited(11, 2).join('\n')).between(12, 12), null);
  assert.equal(pairLines(source, TRANSLATION.slice(0, 12).join('\n')).between(17, 19), null);
  assert.equal(pairLines(source, '').between(5, 19), null);
});

test('words a line’s translation should have settle which line it is', () => {
  const source = 'Our Father,\nwho art in heaven,\nhallowed be thy name.\n\nHail Mary';
  const translation = 'Oče naš, koji jesi na nebesima, sveti se ime tvoje.\n\nZdravo Marijo';

  const { toTranslation } = pairLines(source, translation, new Map([[5, [{ text: 'Zdravo Marijo', verbatim: true }]]]));

  assert.equal(toTranslation[5], 3);
});

test('pairs long documents in time', () => {
  const lines = Array.from({ length: 6_000 }, (_, i) => `Line ${i} has ${'some words '.repeat(1 + (i % 4))}in it.`);
  const source = lines.join('\n\n');
  const texts: Array<[string, string]> = [
    ['out of step', `\n\n${source}`],
    ['half written', lines.slice(0, 3_000).join('\n\n')],
    ['hardly begun', lines[0]],
    ['one long line', lines.join(' ')],
    ['only line breaks', '\n'.repeat(300_000)],
  ];
  for (const [name, translation] of texts) {
    const started = performance.now();
    const { toTranslation } = pairLines(source, translation);
    const took = performance.now() - started;
    assert.ok(took < 2_000, `${name} took ${Math.round(took)} ms`);
    if (name === 'out of step') assert.equal(toTranslation[11_999], 12_001);
  }
});
