import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { plainText } from './citations';
import { prepareScripture, type PassageLookup, type PassageResult } from './scripture.service';

/**
 * Real readings, filled from the Bible as AI Translate fills them.
 *
 * Each case in fixtures/reading-layout.json is a reading copied from a
 * "Keep Watch (Advent) 2026" source document, with what the in-app Bible
 * answered for its citation on 2026-12-06 (cep-cs and sar-hr, the same text
 * production holds). The model is left out: the placeholders come back as they
 * went in, so what is checked is the fill alone.
 *
 * The translation editor shows source and translation side by side and pairs
 * them line by line. A filled reading therefore has to keep the source's
 * stanzas and, inside each stanza, the source's lines (issue #354). The Bible
 * does not help with that: the Czech one stores every verse as one line, and
 * the Croatian one breaks poetic lines of its own, close to the source's but
 * not the same.
 */

interface Case {
  language: string;
  document: string;
  citation: string;
  /** The citation line and the reading under it, as the source document writes them. */
  source: string;
  passages: PassageResult[];
}

const CASES: Case[] = JSON.parse(readFileSync(path.join(import.meta.dirname, 'fixtures', 'reading-layout.json'), 'utf8'));

const LINE_BREAK = /<br\s*\/?>/i;
const ENDS_WITH_BREAK = /<br\s*\/?>\s*$/i;

/** A reading as stanzas of lines: the blocks between blank lines. */
function stanzas(reading: string): string[][] {
  return reading
    .split(/\n[ \t]*\n/)
    .map((block) => block.split('\n').filter((line) => line.trim()))
    .filter((lines) => lines.length > 0);
}

const sourceReading = (c: Case) => c.source.split('\n').slice(1).join('\n').trim();

/** The reading as the translation gets it, with the model keeping every placeholder. */
async function filledReading(c: Case): Promise<string> {
  const lookup: PassageLookup = async (refs) => new Map(c.passages.filter((p) => refs.includes(p.ref)).map((p) => [p.ref, p]));
  const prepared = await prepareScripture(`${c.source}\n\n---\n`, c.language, lookup);
  assert.match(prepared.content, /^\{\{bible:\d+\}\}$/m, 'the reading goes to the model as a placeholder');
  const { content } = prepared.restore(prepared.content);
  return content
    .split('\n')
    .slice(1)
    .join('\n')
    .replace(/\n-{3,}\s*$/, '')
    .trim();
}

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

for (const c of CASES) {
  const name = `${c.language} ${c.citation}`;

  test(`${name}: the filled reading keeps the stanzas of the source`, async () => {
    const filled = stanzas(await filledReading(c));
    assert.equal(filled.length, stanzas(sourceReading(c)).length);
    for (const lines of filled) {
      assert.match(lines[0], /^\*/, 'a stanza opens its italics');
      assert.match(lines[lines.length - 1], /\*$/, 'a stanza closes its italics');
    }
  });

  test(`${name}: the filled reading ends its lines as the source does`, async () => {
    const source = stanzas(sourceReading(c));
    const filled = stanzas(await filledReading(c));
    filled.forEach((lines, i) => {
      const breaks = source[i].some((line) => LINE_BREAK.test(line));
      lines.forEach((line, at) => {
        const last = at === lines.length - 1;
        assert.equal(ENDS_WITH_BREAK.test(line), breaks && !last, `stanza ${i + 1}, line ${at + 1}: ${line}`);
      });
    });
  });

  test(`${name}: the filled reading is the Bible's text, word for word`, async () => {
    const filled = plainText(await filledReading(c));
    const official = c.passages
      .flatMap((p) => [p, p.native])
      .filter((p) => p?.verses?.length)
      .map((p) => oneLine(p!.verses!.map((v) => v.text).join(' ')));
    assert.ok(official.includes(filled), `not the passage as the Bible has it:\n${filled}`);
  });

  test(`${name}: the filled reading breaks each stanza into as many lines as the source`, async () => {
    const lineCounts = (reading: string) => stanzas(reading).map((lines) => lines.length);
    assert.deepEqual(lineCounts(await filledReading(c)), lineCounts(sourceReading(c)));
  });
}
