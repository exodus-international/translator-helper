import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ProjectRole } from '@/generated/prisma/enums';
import {
  canAdministerLanguages,
  canChangeLanguageStatus,
  canDeployLanguage,
  canViewLanguage,
  resolveLanguageViewer,
  visibleLanguages,
} from './language-access';

const HR = { id: 'hr-id', code: 'hr' };
const CS = { id: 'cs-id', code: 'cs' };
const DE = { id: 'de-id', code: 'de' };
const ALL = [HR, CS, DE];

const manager = (...languageIds: string[]) =>
  resolveLanguageViewer({
    isAdmin: false,
    memberships: languageIds.map((languageId) => ({ languageId, role: ProjectRole.PROJECT_MANAGER })),
  });

describe('resolveLanguageViewer', () => {
  it('reads an admin as an admin whatever they are a member of', () => {
    assert.deepEqual(resolveLanguageViewer({ isAdmin: true, memberships: [] }), { kind: 'admin' });
    assert.deepEqual(
      resolveLanguageViewer({
        isAdmin: true,
        memberships: [{ languageId: HR.id, role: ProjectRole.TRANSLATOR }],
      }),
      { kind: 'admin' },
    );
  });

  it('reads a manager by the languages they manage', () => {
    assert.deepEqual(manager(HR.id, DE.id), { kind: 'manager', languageIds: [HR.id, DE.id] });
  });

  it('is nobody when the only memberships are other roles', () => {
    // A reviewer or translator has no business on the language pages: the team
    // and the configuration are decisions made about them, not by them.
    for (const role of [ProjectRole.TRANSLATOR, ProjectRole.REVIEWER, ProjectRole.EDITOR]) {
      assert.deepEqual(resolveLanguageViewer({ isAdmin: false, memberships: [{ languageId: HR.id, role }] }), {
        kind: 'none',
      });
    }
  });

  it('counts only the languages managed, not the ones merely joined', () => {
    const viewer = resolveLanguageViewer({
      isAdmin: false,
      memberships: [
        { languageId: HR.id, role: ProjectRole.PROJECT_MANAGER },
        { languageId: CS.id, role: ProjectRole.REVIEWER },
      ],
    });

    assert.deepEqual(viewer, { kind: 'manager', languageIds: [HR.id] });
  });
});

describe('visibleLanguages', () => {
  it('shows an admin everything', () => {
    assert.deepEqual(visibleLanguages({ kind: 'admin' }, ALL), ALL);
  });

  it('shows a manager only what they manage', () => {
    assert.deepEqual(visibleLanguages(manager(CS.id), ALL), [CS]);
  });

  it('shows nobody nothing', () => {
    assert.deepEqual(visibleLanguages({ kind: 'none' }, ALL), []);
  });
});

describe('canViewLanguage', () => {
  it('lets a manager into the language they manage and no other', () => {
    const viewer = manager(HR.id);

    assert.equal(canViewLanguage(viewer, HR.id), true);
    assert.equal(canViewLanguage(viewer, CS.id), false);
  });

  it('lets an admin into any language', () => {
    assert.equal(canViewLanguage({ kind: 'admin' }, 'anything'), true);
  });

  it('keeps everyone else out', () => {
    assert.equal(canViewLanguage({ kind: 'none' }, HR.id), false);
  });
});

describe('canAdministerLanguages', () => {
  it('is the admin flag, not the manager role', () => {
    // Branch, voice, code and deletion decide what the app does with a
    // language, and getting one wrong breaks something outside it.
    assert.equal(canAdministerLanguages({ kind: 'admin' }), true);
    assert.equal(canAdministerLanguages(manager(HR.id)), false);
    assert.equal(canAdministerLanguages({ kind: 'none' }), false);
  });
});

describe('canDeployLanguage', () => {
  const member = (role: ProjectRole, languageId = HR.id) => ({ isAdmin: false, memberships: [{ languageId, role }] });

  it('lets an editor and a manager publish their own language', () => {
    for (const role of [ProjectRole.EDITOR, ProjectRole.PROJECT_MANAGER]) {
      assert.equal(canDeployLanguage(member(role), HR.id), true, role);
    }
  });

  it('refuses a reviewer and a translator', () => {
    for (const role of [ProjectRole.REVIEWER, ProjectRole.TRANSLATOR]) {
      assert.equal(canDeployLanguage(member(role), HR.id), false, role);
    }
  });

  it('counts only the role held in that language', () => {
    const access = {
      isAdmin: false,
      memberships: [
        { languageId: HR.id, role: ProjectRole.EDITOR },
        { languageId: CS.id, role: ProjectRole.TRANSLATOR },
      ],
    };

    assert.equal(canDeployLanguage(access, HR.id), true);
    assert.equal(canDeployLanguage(access, CS.id), false);
    assert.equal(canDeployLanguage(access, DE.id), false);
  });

  it('lets an administrator publish any language', () => {
    assert.equal(canDeployLanguage({ isAdmin: true, memberships: [] }, CS.id), true);
  });
});

describe('canChangeLanguageStatus', () => {
  const member = (role: ProjectRole, languageId = HR.id) => ({ isAdmin: false, memberships: [{ languageId, role }] });

  it('lets anyone on the language team move a version, whatever their role', () => {
    for (const role of [ProjectRole.TRANSLATOR, ProjectRole.REVIEWER, ProjectRole.EDITOR, ProjectRole.PROJECT_MANAGER]) {
      assert.equal(canChangeLanguageStatus(member(role), HR.id), true, role);
    }
  });

  it('refuses someone who is only on another language', () => {
    assert.equal(canChangeLanguageStatus(member(ProjectRole.PROJECT_MANAGER, CS.id), HR.id), false);
    assert.equal(canChangeLanguageStatus({ isAdmin: false, memberships: [] }, HR.id), false);
  });

  it('lets an administrator move any language', () => {
    assert.equal(canChangeLanguageStatus({ isAdmin: true, memberships: [] }, DE.id), true);
  });
});
