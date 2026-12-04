import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { describe, test } from 'node:test'
import { memoryBible } from './bible.memory'
import { resolvePassage, unknownLanguage, validateReference, VerseBudget } from './bible.passages'
import { prepareTranslation } from './bible.prepare'
import { DEFAULT_INCLUDE, declarationsSchema, type Include } from './bible.types'
import { catalogMeta, TRANSLATIONS } from './lib/translations'
import type { NormalizedTranslation } from './lib/normalized'

// Port of bible-api test/passages.test.ts. Runs against the bible-api data
// directory (BIBLE_DATA_DIR, default ../bible-api/data); skipped without it.
const DATA_DIR = path.resolve(process.env.BIBLE_DATA_DIR ?? path.join(process.cwd(), '..', 'bible-api', 'data'))
const skip = fs.existsSync(path.join(DATA_DIR, 'normalized', 'rsvce-en.json')) ? false : `no Bible data at ${DATA_DIR}`

describe('resolvePassage (bible-api data)', { skip }, async () => {
  if (skip) return
  const index = memoryBible(
    TRANSLATIONS.map((def) => {
      const raw = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'normalized', `${def.code}.json`), 'utf8')) as NormalizedTranslation
      const declFile = path.join(DATA_DIR, 'versification', `${def.code}.json`)
      const decl = fs.existsSync(declFile) ? declarationsSchema.parse(JSON.parse(fs.readFileSync(declFile, 'utf8'))) : null
      return prepareTranslation(raw, catalogMeta(def.code)!, decl)
    }),
  )
  const t = (key: string) => index.findTranslation(key)!
  const resolve = (ref: string, tr: ReturnType<typeof t>, include?: Include) => resolvePassage(index, ref, tr, include)
  const validate = (ref: string) => validateReference(index, ref)
  const hr = t('hr')
  const de = t('de')
  const en = t('en')

  test('ok: maps, renders in the target convention and returns verse ids', async () => {
    const r = await resolve('John 3:16-17', hr)
    assert.equal(r.status, 'ok')
    assert.equal(r.book, 'JHN')
    assert.equal(r.rendered, 'Iv 3,16-17')
    assert.deepEqual(r.verses?.map((v) => v.id), ['JHN.3.16', 'JHN.3.17'])
    assert.ok(r.text?.startsWith('Jer je Bog tako ljubio svijet'))
    assert.deepEqual(r.notes, [])
  })

  test('ok: the source translation itself', async () => {
    const r = await resolve('Ps 23:1', en)
    assert.equal(r.status, 'ok')
    assert.equal(r.rendered, 'Ps 23:1')
    assert.ok(r.text?.startsWith('The Lord is my shepherd'))
  })

  test('ok: a verse list renders with the language list separator', async () => {
    assert.equal((await resolve('Dan 13:1-9, 15-18', de)).rendered, 'Dan 13,1-9.15-18')
    assert.equal((await resolve('Rom 8:28; 30', hr)).rendered, 'Rim 8,28.30')
  })

  // As the teams wrote DAY 07 of Advent 2026 by hand.
  test('ok: a range into the next chapter stays one range, in every language', async () => {
    const ref = 'Matthew 9:35–10:1, 5a, 6-8'
    assert.equal((await resolve(ref, en)).rendered, 'Matt 9:35-10:1, 5a, 6-8')
    assert.equal((await resolve(ref, hr)).rendered, 'Mt 9,35-10,1.5a.6-8')
    assert.equal((await resolve(ref, de)).rendered, 'Mt 9,35-10,1.5a.6-8')
    assert.equal((await resolve(ref, t('hu'))).rendered, 'Mt 9,35–10,1.5a.6-8')
    assert.equal((await resolve(ref, t('sk'))).rendered, 'Mt 9,35–10,1.5a.6–8')
    assert.equal((await resolve('Genesis 1:1-2:3', hr)).rendered, 'Post 1,1-2,3')
    assert.equal((await resolve('John 3:16-5:2', hr)).rendered, 'Iv 3,16-5,2')
    assert.equal((await resolve('Gen 1-2', hr)).rendered, 'Post 1-2')
  })

  test('ok: a verse_tag in Slovak names the book and keeps plain hyphens', async () => {
    const sk = t('sk')
    const r = await resolve('Matthew 4:18-22', sk)
    assert.equal(r.rendered, 'Mt 4,18–22')
    assert.equal(r.tag, 'Matúš 4,18-22')
    assert.equal((await resolve('Matúš 4,18-22', sk)).rendered, 'Mt 4,18–22')
    assert.equal((await resolve('Matthew 4:18-22', hr)).tag, undefined)
  })

  test('partial: verses past the end of the chapter are noted', async () => {
    const r = await resolve('John 3:30-40', hr)
    assert.equal(r.status, 'partial')
    assert.equal(r.rendered, 'Iv 3,30-36')
    assert.ok(r.notes.some((n) => n.includes('3:37-40')))
  })

  test('partial: a merged target verse is returned once with verse_end', async () => {
    const r = await resolve('Matt 17:20-22', de)
    assert.equal(r.status, 'partial')
    assert.deepEqual(
      r.verses?.map((v) => [v.id, v.verse_end]),
      [
        ['MAT.17.20-21', 21],
        ['MAT.17.22', undefined],
      ],
    )
  })

  test('a verse list that moves to the next chapter', async () => {
    const r = await resolve('Exodus 5:22-23, 6:1-13', hr)
    assert.equal(r.status, 'ok')
    assert.equal(r.verses?.length, 15)
  })

  test('a book of one chapter cited by verse alone', async () => {
    const r = await resolve('Jude 5-13, 17-23', en)
    assert.equal(r.status, 'ok')
    assert.equal(r.rendered, 'Jude 5-13, 17-23')
    const phlm = await resolve('Phlm 4', hr)
    assert.equal(phlm.verses?.[0]?.id, 'PHM.1.4')
    assert.equal(phlm.rendered, 'Flm 4')
    const firstAndThird = await resolve('Jude 1:1, 3', en)
    assert.equal(firstAndThird.rendered, 'Jude 1:1, 3')
    assert.deepEqual((await resolve(firstAndThird.rendered!, en)).verses?.map((v) => v.id), ['JUD.1.1', 'JUD.1.3'])
  })

  test('unparseable', async () => {
    assert.equal((await resolve('love', hr)).status, 'unparseable')
  })

  test('unknown_book: no prefix guessing', async () => {
    assert.equal((await resolve('Xyz 1:1', hr)).status, 'unknown_book')
    assert.equal((await resolve('Revel 1:1', en)).status, 'unknown_book')
  })

  test('unknown_language', async () => {
    assert.equal(unknownLanguage('John 3:16', 'xx').status, 'unknown_language')
  })

  test('psalm titles numbered as verses shift the psalm', async () => {
    const r = await resolve('Ps 51:3', hr)
    assert.equal(r.status, 'ok')
    assert.equal(r.rendered, 'Ps 51,5')
    assert.ok(r.text?.startsWith('Jer ja poznajem svoje bezakonje'))
    assert.equal((await resolve('Ps 22:1', de)).rendered, 'Ps 22,2')
  })

  test('a whole psalm leaves out the numbered title and says so', async () => {
    const r = await resolve('Ps 51', de)
    assert.equal(r.status, 'ok')
    assert.equal(r.rendered, 'Ps 51,3-21')
    assert.deepEqual(r.notes, ['eue-de PSA 51:1-2 has no counterpart in rsvce-en and is not included.'])
  })

  test('versification_unmapped: a chapter numbered differently', async () => {
    const r = await resolve('Ps 60:1', t('sk'))
    assert.equal(r.status, 'versification_unmapped')
    assert.equal(r.text, undefined)
  })

  test('versification_unmapped: equal verse counts with shifted text (Ps 13)', async () => {
    assert.equal((await resolve('Ps 13:1', de)).status, 'versification_unmapped')
  })

  test('versification_unmapped: a book held for manual review', async () => {
    assert.equal((await resolve('Esth 1:1', hr)).status, 'versification_unmapped')
  })

  test('out_of_range', async () => {
    assert.equal((await resolve('John 3:99', hr)).status, 'out_of_range')
    assert.equal((await resolve('Matt 18:11', hr)).status, 'out_of_range')
  })

  test('include.source adds the RSV-CE side', async () => {
    const r = await resolve('John 3:16', hr, { ...DEFAULT_INCLUDE, source: true })
    assert.equal(r.source?.rendered, 'John 3:16')
    assert.ok(r.source?.text?.startsWith('For God so loved the world'))
    // AI translation lays a reading out by these verses.
    assert.deepEqual(r.source?.verses?.map((v) => v.id), ['JHN.3.16'])
  })

  test('validateReference normalizes to the source convention', async () => {
    assert.deepEqual(
      await Promise.all(
        ['Exod 3:14', '1 Kgs 1:1', 'love'].map(async (ref) => {
          const v = await validate(ref)
          return [v.status, v.normalized]
        }),
      ),
      [
        ['ok', 'Exod 3:14'],
        ['ok', '1 Kgs 1:1'],
        ['unparseable', undefined],
      ],
    )
  })
  test('a part of a verse cited alone stays apart from the verses before it', async () => {
    assert.equal((await resolve('Luke 1:46-48, 49b', hr)).rendered, 'Lk 1,46-48.49b')
    assert.equal((await resolve('Luke 1:80; 2:1b', hr)).rendered, 'Lk 1,80; 2,1b')
  })

  test('refuses a passage longer than a citation', async () => {
    const r = await resolve('Ps 1-150', t('sar-hr'))
    assert.equal(r.status, 'out_of_range')
    assert.match(r.notes[0]!, /more than 300 verses/)
    assert.equal((await resolve('Ps 119', t('sar-hr'))).status, 'ok')
    const split = await resolve('Gen 1-10; Exod 1-10', t('sar-hr'))
    assert.equal(split.status, 'out_of_range')
    assert.match(split.notes[0]!, /more than 300 verses/)
  })

  test('charges one budget across references, resolved or not', async () => {
    const budget = new VerseBudget(200)
    assert.equal((await resolvePassage(index, 'Ps 119', t('sar-hr'), DEFAULT_INCLUDE, budget)).status, 'ok')
    assert.equal(budget.remaining, 24)
    const over = await resolvePassage(index, 'John 3', t('sar-hr'), DEFAULT_INCLUDE, budget)
    assert.equal(over.status, 'out_of_range')
    assert.deepEqual(over.notes, ['Too many verses in one request.'])
  })
  // The second reading, in the target's own numbering, reads chapters the first did not.
  const counting = () => {
    let reads = 0
    const chapterText = index.chapterText.bind(index)
    const spy = Object.assign(Object.create(index), {
      chapterText: (bookId: string, chapter: number) => {
        reads++
        return chapterText(bookId, chapter)
      },
    }) as typeof index
    return { spy, reads: () => reads }
  }
  const NATIVE: Include = { ...DEFAULT_INCLUDE, native: true }

  test('a reference refused for its size is not read again in the target numbering', async () => {
    const { spy, reads } = counting()
    const r = await resolvePassage(spy, 'Ps 1-150', t('sar-hr'), NATIVE)
    assert.equal(r.status, 'out_of_range')
    assert.equal(reads(), 0)
  })

  test('the target-numbering reading reads at most 30 chapters across all the books of a reference', async () => {
    const list = (book: string) => `${book} ${Array.from({ length: 20 }, (_, i) => `${i + 1}:1`).join(', ')}`
    const ref = `${list('Gen')}; ${list('Exod')}`
    const plain = counting()
    await resolvePassage(plain.spy, ref, t('sar-hr'), DEFAULT_INCLUDE)
    const both = counting()
    await resolvePassage(both.spy, ref, t('sar-hr'), NATIVE)
    assert.ok(both.reads() - plain.reads() <= 30, `${both.reads() - plain.reads()} chapters read`)
  })

  test('the target-numbering reading is charged before its chapters are read', async () => {
    const first = new VerseBudget(1000)
    await resolvePassage(index, 'Ps 51:3-6', t('sar-hr'), DEFAULT_INCLUDE, first)
    const cost = 1000 - first.remaining
    const { spy, reads } = counting()
    const budget = new VerseBudget(cost)
    await resolvePassage(spy, 'Ps 51:3-6', t('sar-hr'), NATIVE, budget)
    assert.equal(budget.refused, true)
    const mainOnly = counting()
    await resolvePassage(mainOnly.spy, 'Ps 51:3-6', t('sar-hr'), DEFAULT_INCLUDE, new VerseBudget(cost))
    assert.equal(reads(), mainOnly.reads())
  })

  test('a chapter only the target numbering has is charged before it is read', async () => {
    const { spy, reads } = counting()
    const budget = new VerseBudget(0)
    await resolvePassage(spy, 'Joel 4', t('sar-hr'), NATIVE, budget)
    assert.equal(budget.refused, true)
    assert.equal(reads(), 0)
  })
})
