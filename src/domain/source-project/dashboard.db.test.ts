import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import prisma from '@/lib/db';
import { SEEDED_USERS, seededUser } from '../../../tests/seeded';
import { getSourceProjectsForUser, getTeamProjectsForUser } from './source-project.repository';

after(() => prisma.$disconnect());

describe('dashboard scope', () => {
  it('limits both project progress and team assignments to the signed-in member’s languages', async () => {
    const user = await seededUser(SEEDED_USERS.translator);
    const [projects, team] = await Promise.all([
      getSourceProjectsForUser(user.id, false),
      getTeamProjectsForUser(user.id, false),
    ]);
    const project = projects.find((p) => p.slug === 'exodus90');
    assert.ok(project);
    assert.deepEqual(
      project.languages.map((language) => language.code),
      ['cs', 'sk'],
    );
    const allowed = new Set(project.languages.map((language) => language.id));
    const details = team.find((p) => p.id === project.id);
    assert.ok(details);
    assert.equal(details.documents.length, project.documents);
    const versions = details.documents.flatMap((document) => document.versions);
    assert.ok(versions.length > 0);
    assert.ok(versions.every((v) => allowed.has(v.languageId) && !('content' in v)));
    assert.equal(versions.filter((v) => v.status === 'DEPLOYED').length, project.deployed);
    assert.ok(team.every((p) => p.translationProjects.every(({ language }) => allowed.has(language.id))));
  });

  it('shows administrators all project languages except the source language', async () => {
    const admin = await seededUser(SEEDED_USERS.admin);
    const team = await getTeamProjectsForUser(admin.id, true);
    const codes = team.flatMap((p) => p.translationProjects.map(({ language }) => language.code));
    assert.ok(codes.includes('hr'));
    assert.ok(!codes.includes('en'));
  });
});
