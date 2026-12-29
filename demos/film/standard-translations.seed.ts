/**
 * What the standard translations film is recorded on: a Croatian dictionary,
 * a day with an empty translation for the AI, and a day translated by hand
 * that differs from the dictionary in three places.
 *
 * Runs on top of `pnpm db:seed`, on a database of its own (see demos/film/README.md).
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { DocumentStatus, DocumentType, PrismaClient } from '../../src/generated/prisma/client';
import { GLORY_BE_HR } from '../../src/domain/standard-translation/fixtures/croatian';
import { sourceKeyOf } from '../../src/domain/standard-translation/match-form';
import { sourceKeyHashOf } from '../../src/domain/standard-translation/source-key-hash';

const databaseUrl = process.env.DATABASE_URL ?? '';
if (!databaseUrl.endsWith('/translation_helper_film')) {
  throw new Error('The film records on its own database: set DATABASE_URL to translation_helper_film.');
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

const GLORY_BE = [
  'Glory be to the Father, and to the Son, and to the Holy Spirit,',
  'as it was in the beginning, is now, and ever shall be, world without end. Amen.',
];

const DAY_21_EN = `# Day 21 - The Door to Freedom

## Begin in Silence

Find a quiet place before the day starts. Begin with the Sign of the Cross, and remember whose presence you are in.

> *${GLORY_BE[0]}*
> *${GLORY_BE[1]}* <!-- pause-duration="10s" -->

## Morning Reflection

Discipline is not a wall around your life. It is the door to freedom. A man who prays the Liturgy of the Hours learns to give every part of his day back to God.

## Closing Prayer

> *Lord Jesus Christ, Son of God, have mercy on me, a sinner.*
`;

const DAY_22_EN = `# Day 22 - Strength for Today

## Opening Prayer

> *Come, Holy Spirit, fill the hearts of your faithful.*

## Morning Reflection

Yesterday's victory does not win today's battle. Ask again for the grace to be faithful in small things, and pray the Liturgy of the Hours with your brothers.

> *${GLORY_BE[0]}*
> *${GLORY_BE[1]}* <!-- pause-duration="10s" -->

## Closing Prayer

> *Lord Jesus Christ, Son of God, have mercy on me, a sinner.*
`;

const DAY_22_HR = `# Dan 22 - Snaga za danas

## Početna molitva

> *Dođi, Duše Sveti, napuni srca svojih vjernih.*

## Jutarnje razmišljanje

Jučerašnja pobjeda ne dobiva današnju bitku. Ponovno zamoli za milost da budeš vjeran u malim stvarima i moli Liturgiju časova sa svojom braćom.

> *Slava Ocu i Sinu i Duhu Svetomu.*
> *Kako bijaše na početku, tako i sada i uvijek i u vijeke vjekova. Amen.* <!-- pause-duration="10s" -->

## Završna molitva

> *Gospodine Isuse Kriste, Sine Božji, smiluj se meni grešnom.*
`;

const ENTRIES = [
  { name: 'Glory Be', sourceText: GLORY_BE.join('\n'), targetText: GLORY_BE_HR },
  { name: 'Sign of the Cross', sourceText: 'Sign of the Cross', targetText: 'znak križa' },
  { name: 'Liturgy of the Hours', sourceText: 'Liturgy of the Hours', targetText: 'Liturgija časova' },
  {
    name: 'Jesus Prayer',
    sourceText: 'Lord Jesus Christ, Son of God, have mercy on me, a sinner.',
    targetText: 'Gospodine Isuse Kriste, Sine Božji, smiluj se meni grešniku.',
  },
  { name: 'Morning heading', sourceText: 'Morning Reflection', targetText: 'Jutarnje razmišljanje' },
  { name: 'Closing heading', sourceText: 'Closing Prayer', targetText: 'Završna molitva' },
  { name: 'Program name', sourceText: 'Exodus 90', targetText: 'Exodus 90', fixedForm: true },
  { name: 'Weekly meeting', sourceText: 'Fraternity Meeting', targetText: 'Susret bratstva', project: 'exodus90' },
];

async function main() {
  const [croatian, english, project, author] = await Promise.all([
    prisma.language.findUniqueOrThrow({ where: { code: 'hr' }, select: { id: true } }),
    prisma.language.findUniqueOrThrow({ where: { code: 'en' }, select: { id: true } }),
    prisma.sourceProject.findUniqueOrThrow({ where: { slug: 'exodus90' }, select: { id: true } }),
    prisma.user.findUniqueOrThrow({ where: { email: 'reviewer@example.org' }, select: { id: true } }),
  ]);

  await prisma.standardTranslation.deleteMany({ where: { languageId: croatian.id } });
  // About a day apart, so the page's dates read like a dictionary in use.
  for (const [index, { project: slug, ...entry }] of ENTRIES.entries()) {
    const sourceKey = sourceKeyOf(entry.sourceText);
    const at = new Date(Date.now() - (index + 2) * 26 * 60 * 60 * 1000);
    await prisma.standardTranslation.create({
      data: {
        ...entry,
        sourceProjectId: slug ? project.id : null,
        languageId: croatian.id,
        sourceKey,
        sourceKeyHash: sourceKeyHashOf(sourceKey),
        createdById: author.id,
        updatedById: author.id,
        createdAt: at,
        updatedAt: at,
      },
    });
  }

  const days = [
    { slug: 'ex90-day-21', title: 'Day 21 - The Door to Freedom', file: '21.md', en: DAY_21_EN, hr: '' },
    { slug: 'ex90-day-22', title: 'Day 22 - Strength for Today', file: '22.md', en: DAY_22_EN, hr: DAY_22_HR },
  ];
  await prisma.document.deleteMany({ where: { slug: { in: days.map((day) => day.slug) } } });
  for (const day of days) {
    await prisma.document.create({
      data: {
        slug: day.slug,
        title: day.title,
        type: DocumentType.DAY,
        labels: ['week-3'],
        originalFilename: day.file,
        sourceProjectId: project.id,
        versions: {
          create: [
            { languageId: english.id, content: day.en, status: DocumentStatus.APPROVED, userId: author.id },
            { languageId: croatian.id, content: day.hr, status: DocumentStatus.IN_PROGRESS, userId: author.id },
          ],
        },
      },
    });
  }
  console.log(`Film data ready: ${ENTRIES.length} Croatian standard translations, ${days.length} days.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
