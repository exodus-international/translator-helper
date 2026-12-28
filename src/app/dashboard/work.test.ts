import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildTeamWork, matchesFilter, matchesSearch, sortWork } from './work';

type TeamProject = Parameters<typeof buildTeamWork>[0][number];
type Version = TeamProject['documents'][number]['versions'][number];

const language = { id: 'cs', code: 'cs', name: 'Czech' };
const translator = { id: '1', name: 'Alice', email: 'alice@example.org', image: null };
const reviewer = { ...translator, id: '2', name: 'Bob' };
const draft: Version = {
  status: 'IN_PROGRESS',
  languageId: language.id,
  user: translator,
  reviewer,
  updatedAt: new Date('2026-03-01'),
  deadline: new Date('2026-03-03'),
  reviewDeadline: new Date('2026-03-05'),
};

function queue(...versions: Partial<Version>[]) {
  return buildTeamWork([
    {
      id: 'project',
      slug: 'readings',
      name: 'Readings',
      translationProjects: [{ language }],
      documents: versions.map((change, i) => ({
        id: String(i),
        title: `Day ${i}`,
        type: 'DAY',
        slug: `day-${i}`,
        deadline: new Date('2026-03-07'),
        versions: [{ ...draft, ...change }],
      })),
    },
  ]);
}

describe('dashboard work', () => {
  it('uses the active stage for both ownership and deadline, including the end of a date-only deadline', () => {
    const [translating, reviewing, fallback] = queue(
      {},
      { status: 'PENDING_REVIEW' },
      { status: 'PENDING_REVIEW', reviewDeadline: null, deadline: null },
    );
    assert.equal(translating.owner, translator);
    assert.equal(translating.deadline, draft.deadline);
    assert.equal(reviewing.owner, reviewer);
    assert.equal(reviewing.dueAt, Date.parse('2026-03-06T00:00:00Z'));
    assert.equal(fallback.dueAt, Date.parse('2026-03-08T00:00:00Z'));
  });

  it('prioritizes my next step over handoffs and uses the version deadline if no review deadline is set', () => {
    const work = queue({ status: 'PENDING_REVIEW', reviewDeadline: null }, { deadline: new Date('2026-04-04') });
    const [mine, waiting] = sortWork(work, translator.id);
    assert.equal(mine.document.id, '1');
    assert.equal(waiting.deadline, draft.deadline);
    assert.equal(matchesFilter(waiting, 'waiting', translator.id), true);
    assert.equal(matchesFilter(waiting, 'review', translator.id), false);
    assert.equal(matchesFilter(waiting, 'review', reviewer.id), true);
  });

  it('keeps one row and one current task when one person has both roles', () => {
    const items = queue({ reviewer: translator });
    assert.equal(items.length, 1);
    assert.equal(matchesFilter(items[0], 'translate', translator.id), true);
    assert.equal(matchesFilter(items[0], 'waiting', translator.id), false);
  });

  it('counts missing versions as unassigned and excludes approved, deployed and unrelated languages', () => {
    const work = queue(
      { languageId: 'other' },
      { status: 'APPROVED' },
      { status: 'DEPLOYED' },
      { status: 'PENDING_REVIEW', reviewer: null },
      { reviewer: null },
    );
    assert.equal(work.length, 3);
    const unassigned = work.filter((item) => matchesFilter(item, 'unassigned'));
    assert.deepEqual(
      unassigned.map((item) => item.status),
      ['PENDING_REVIEW', 'PENDING_TRANSLATION'],
    );
    assert.equal(unassigned[1].translator, null);
  });

  it('searches both people, document, language and project', () => {
    const [item] = queue({});
    for (const word of ['alice', 'bob', 'day 0', 'czech', 'readings']) assert.ok(matchesSearch(item, word));
    assert.equal(matchesSearch(item, 'missing'), false);
  });
});
