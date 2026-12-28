import { userBriefColumns } from '@/domain/user/user.select';
import prisma from '@/lib/db';
import { ProjectRole } from '@/generated/prisma/enums';

/**
 * Access control is language-based: a UserLanguage row grants its role on every
 * translation project in that language. These queries are the single pivot point
 * for `authorize({ project, role })` and the source-project permission helpers.
 */

export const REVIEWER_ELIGIBLE_ROLES: ProjectRole[] = [ProjectRole.REVIEWER, ProjectRole.EDITOR, ProjectRole.PROJECT_MANAGER];

const memberUserSelect = userBriefColumns;

export async function getUserLanguages(userId: string) {
  return prisma.userLanguage.findMany({
    where: {
      userId,
    },
    include: {
      language: true,
    },
    orderBy: {
      language: {
        name: 'asc',
      },
    },
  });
}

/**
 * Replaces the user's language assignments, preserving the role on languages
 * the user already had. Languages added here start at the lowest role
 * (TRANSLATOR).
 *
 * Only registration calls this: a user accepting an invitation has no
 * memberships yet, so replacing the whole set cannot take a role away. It was
 * also the Users page's edit control, where it could and did -- unticking a
 * language and re-ticking it demoted a Project Manager to Translator without
 * saying so. That screen writes through `setUserLanguageRole` now.
 */
export async function setUserLanguages(userId: string, languageIds: string[]) {
  await prisma.$transaction([
    prisma.userLanguage.deleteMany({
      where: {
        userId,
        languageId: { notIn: languageIds },
      },
    }),
    // An empty `update` is what preserves the role of a language the user keeps.
    ...languageIds.map((languageId) =>
      prisma.userLanguage.upsert({
        where: { userId_languageId: { userId, languageId } },
        create: { userId, languageId, role: ProjectRole.TRANSLATOR },
        update: {},
      }),
    ),
  ]);

  return getUserLanguages(userId);
}

// ─── Project access ──────────────────────────────────────────

/**
 * The roles a user holds on a translation project, resolved through the
 * project's language. Returns at most one role — kept as an array so the
 * `authorize()` gateway and its call sites stay unchanged.
 */
export async function getUserRolesInProject(userId: string, translationProjectId: string): Promise<ProjectRole[]> {
  const userLanguage = await prisma.userLanguage.findFirst({
    where: {
      userId,
      language: {
        translationProjects: {
          some: { id: translationProjectId },
        },
      },
    },
    select: { role: true },
  });

  return userLanguage ? [userLanguage.role] : [];
}

/** The user's role for a language, or null when they are not assigned to it. */
export async function getUserRoleForLanguage(userId: string, languageId: string): Promise<ProjectRole | null> {
  const userLanguage = await prisma.userLanguage.findUnique({
    where: { userId_languageId: { userId, languageId } },
    select: { role: true },
  });

  return userLanguage?.role ?? null;
}

/** Everyone with access to a translation project, via its language. */
export async function listTranslationProjectMembers(translationProjectId: string) {
  return prisma.userLanguage.findMany({
    where: {
      language: {
        translationProjects: {
          some: { id: translationProjectId },
        },
      },
    },
    include: {
      user: { select: memberUserSelect },
    },
    orderBy: {
      user: { name: 'asc' },
    },
  });
}

export async function getProjectReviewers(translationProjectId: string) {
  return prisma.userLanguage.findMany({
    where: {
      role: { in: REVIEWER_ELIGIBLE_ROLES },
      language: {
        translationProjects: {
          some: { id: translationProjectId },
        },
      },
    },
    include: {
      user: { select: memberUserSelect },
    },
    orderBy: {
      user: { name: 'asc' },
    },
  });
}

export async function isUserProjectManagerForSourceProject(userId: string, sourceProjectId: string): Promise<boolean> {
  const match = await prisma.userLanguage.findFirst({
    where: {
      userId,
      role: ProjectRole.PROJECT_MANAGER,
      language: {
        translationProjects: {
          some: { sourceProjectId },
        },
      },
    },
    select: { id: true },
  });

  return !!match;
}

export async function isUserMemberOfSourceProject(userId: string, sourceProjectId: string): Promise<boolean> {
  const match = await prisma.userLanguage.findFirst({
    where: {
      userId,
      language: {
        translationProjects: {
          some: { sourceProjectId },
        },
      },
    },
    select: { id: true },
  });

  return !!match;
}

/**
 * How many target languages a user is on. The root layout asks this on every
 * request to decide whether one sidebar link renders, so it counts rather than
 * loading each language row to look at a flag.
 */
export async function countUserTargetLanguages(userId: string): Promise<number> {
  return prisma.userLanguage.count({ where: { userId, language: { isSource: false } } });
}

/** Whether this person manages any language, for the sidebar's Languages entry. */
export async function countManagedLanguages(userId: string): Promise<number> {
  return prisma.userLanguage.count({ where: { userId, role: ProjectRole.PROJECT_MANAGER } });
}

/**
 * A language's roster. The language-scoped read the team page needs: the
 * project-scoped `listTranslationProjectMembers` answers the same question
 * through a project, which is the indirection the team page exists to drop.
 */
export async function listLanguageMembers(languageId: string) {
  return prisma.userLanguage.findMany({
    where: { languageId },
    include: {
      user: { select: memberUserSelect },
    },
    orderBy: {
      user: { name: 'asc' },
    },
  });
}

/** Fetch each editable language roster once, even when it spans several projects. */
export async function listDashboardTeams(userId: string, isAdmin: boolean) {
  const teams = await prisma.language.findMany({
    where: {
      isSource: false,
      translationProjects: { some: { sourceProject: { status: 'ACTIVE' } } },
      ...(!isAdmin && { users: { some: { userId, role: ProjectRole.PROJECT_MANAGER } } }),
    },
    select: {
      id: true,
      users: {
        where: { user: { banned: false } },
        orderBy: { user: { name: 'asc' } },
        select: { role: true, user: { select: memberUserSelect } },
      },
    },
  });
  return teams.map(({ id, users }) => ({
    languageId: id,
    translators: users.map(({ user }) => user),
    reviewers: isAdmin
      ? users.filter(({ role }) => REVIEWER_ELIGIBLE_ROLES.includes(role)).map(({ user }) => user)
      : null,
  }));
}

// ─── Membership CRUD ─────────────────────────────────────────

/** Grants (or changes) a user's role for a language. */
export async function setUserLanguageRole(userId: string, languageId: string, role: ProjectRole) {
  return prisma.userLanguage.upsert({
    where: { userId_languageId: { userId, languageId } },
    create: { userId, languageId, role },
    update: { role },
    include: {
      user: { select: memberUserSelect },
      language: true,
    },
  });
}

/** Revokes a user's access to every project in a language. */
export async function removeUserFromLanguage(userId: string, languageId: string) {
  return prisma.userLanguage.deleteMany({
    where: { userId, languageId },
  });
}
