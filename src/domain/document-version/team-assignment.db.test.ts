import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import prisma from '@/lib/db';
import { listDashboardTeams } from '../user-language/user-language.repository';
import { SEEDED_USERS, seededLanguage, seededSourceProject, seededUser } from '../../../tests/seeded';
import { saveTeamAssignment, teamAssignmentSchema } from './team-assignment';

after(() => prisma.$disconnect());

test('only managed languages supply assignment options and only admins get reviewer controls', async () => {
  const member = await seededUser(SEEDED_USERS.translator);
  const manager = await seededUser(SEEDED_USERS.translator2);
  const admin = await seededUser(SEEDED_USERS.admin);
  const german = await seededLanguage('de');
  assert.deepEqual(await listDashboardTeams(member.id, false), []);
  const teams = await listDashboardTeams(manager.id, false);
  assert.deepEqual(
    teams.map((team) => team.languageId),
    [german.id],
  );
  assert.ok(teams[0].translators.some((person) => person.id === manager.id));
  assert.equal(teams[0].reviewers, null);
  const slovak = await seededLanguage('sk');
  const team = (await listDashboardTeams(admin.id, true)).find((team) => team.languageId === slovak.id);
  assert.ok(team);
  assert.ok(team.translators.some((person) => person.id === member.id));
  assert.ok(team.reviewers?.length);
  assert.ok(!team.reviewers.some((person) => person.id === member.id));
});

test('team assignment preserves untouched fields and rejects stale, invalid and closed work', async () => {
  const project = await seededSourceProject('exodus90');
  const { id: languageId } = await seededLanguage('sk');
  const actor = await seededUser(SEEDED_USERS.admin);
  const translator = await seededUser(SEEDED_USERS.translator);
  const reviewer = await seededUser(SEEDED_USERS.reviewer);
  const outsider = await seededUser(SEEDED_USERS.translator2);
  const { id: documentId } = await prisma.document.create({
    data: { sourceProjectId: project.id, title: 'Assignment test', slug: randomUUID(), labels: [] },
  });
  const write = (expectedUpdatedAt: number | null, fields: object) =>
    saveTeamAssignment(teamAssignmentSchema.parse({ documentId, languageId, expectedUpdatedAt, ...fields }), actor.id);
  try {
    assert.ok((await write(null, { reviewerId: translator.id })).error);
    assert.ok((await write(null, { userId: outsider.id })).error);
    assert.ok((await write(null, { reviewDeadline: '2027-01-03' })).error);
    assert.equal(await prisma.documentVersion.count({ where: { documentId } }), 0);

    const first = await write(null, { reviewerId: reviewer.id, reviewDeadline: '2027-01-07' });
    assert.ok(!first.error);
    assert.equal(first.version.user, null);
    assert.equal(first.version.reviewer?.id, reviewer.id);
    assert.equal(first.version.status, 'PENDING_TRANSLATION');
    assert.ok((await write(null, { userId: translator.id })).error);
    const both = await write(first.version.updatedAt.getTime(), { userId: translator.id, deadline: '2027-01-04' });
    assert.ok(!both.error);
    assert.equal(both.version.reviewDeadline?.toISOString(), '2027-01-07T00:00:00.000Z');
    const cleared = await write(both.version.updatedAt.getTime(), { reviewerId: null });
    assert.ok(!cleared.error);
    assert.equal(cleared.version.reviewer, null);
    assert.equal(cleared.version.reviewDeadline, null);
    assert.equal(cleared.version.deadline?.toISOString(), '2027-01-04T00:00:00.000Z');
    const updated = await write(cleared.version.updatedAt.getTime(), { deadline: null });
    assert.ok(!updated.error);
    assert.equal(updated.version.user?.id, translator.id);
    assert.equal(updated.version.deadline, null);

    const current = await prisma.documentVersion.update({
      where: { id: first.version.id },
      data: { status: 'APPROVED' },
    });
    assert.ok((await write(current.updatedAt.getTime(), { userId: null })).error);
  } finally {
    await prisma.document.delete({ where: { id: documentId } });
  }
});
