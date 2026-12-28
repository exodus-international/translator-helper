import { EDITOR_OR_ABOVE } from '@/constants/project-role';
import { ProjectRole } from '@/generated/prisma/enums';

/**
 * Who may see a language's pages, and how much of them.
 *
 * Membership has been language-scoped since #150, and a manager was already
 * trusted to staff their language from the project board -- the consolidation
 * took that away by accident. This puts it back where the scope is legible:
 * the people responsible for a language manage its team and read its progress,
 * and the settings that decide what the app *does* with a language stay with
 * administrators.
 *
 * The split is by consequence, not by seniority. A branch name decides where
 * content is published, a voice decides what gets generated, a code is in every
 * URL, and a deletion cannot be undone. A manager who gets one of those wrong
 * breaks something outside their language; a manager who gets the team wrong
 * inconveniences their own.
 */

export type LanguageViewer =
  | { kind: 'admin' }
  | { kind: 'manager'; languageIds: string[] }
  | { kind: 'none' };

export interface LanguageMembership {
  languageId: string;
  role: ProjectRole;
}

/** What a signed-in person is, as far as the language pages are concerned. */
export function resolveLanguageViewer(params: { isAdmin: boolean; memberships: LanguageMembership[] }): LanguageViewer {
  if (params.isAdmin) {
    return { kind: 'admin' };
  }

  const languageIds = params.memberships
    .filter((membership) => membership.role === ProjectRole.PROJECT_MANAGER)
    .map((membership) => membership.languageId);

  return languageIds.length > 0 ? { kind: 'manager', languageIds } : { kind: 'none' };
}

/** The index lists every language for an admin, and a manager's own otherwise. */
export function visibleLanguages<T extends { id: string }>(viewer: LanguageViewer, languages: T[]): T[] {
  if (viewer.kind === 'admin') return languages;
  if (viewer.kind === 'none') return [];

  return languages.filter((language) => viewer.languageIds.includes(language.id));
}

export function canViewLanguage(viewer: LanguageViewer, languageId: string): boolean {
  if (viewer.kind === 'admin') return true;
  if (viewer.kind === 'none') return false;

  return viewer.languageIds.includes(languageId);
}

/**
 * Creating and deleting a language, and everything on its settings tab, is
 * administration. A manager sees the same configuration verdict on the
 * overview -- knowing the branch is missing is exactly what makes them ask.
 */
export function canAdministerLanguages(viewer: LanguageViewer): boolean {
  return viewer.kind === 'admin';
}

/**
 * Deploying publishes a language's approved work to the content repository.
 *
 * It belongs to the language's editors and its manager, and to administrators.
 * That is more people than `canViewLanguage` lets in: deploying finishes the
 * language's work, while its pages staff the team. The settings that decide
 * *where* the work lands stay with administrators. The server asks the same
 * question with `authorize({ language, role: 'editor' })`.
 */
export function canDeployLanguage(
  params: { isAdmin: boolean; memberships: LanguageMembership[] },
  languageId: string,
): boolean {
  return (
    params.isAdmin ||
    params.memberships.some(
      (membership) => membership.languageId === languageId && EDITOR_OR_ABOVE.includes(membership.role),
    )
  );
}

/**
 * Moving a document version through its workflow is open to everyone on that
 * language's team, in any role, and to administrators. The translator being
 * away must not block the document. The server asks the same question with
 * `authorize({ language, role: 'member' })`.
 */
export function canChangeLanguageStatus(
  params: { isAdmin: boolean; memberships: LanguageMembership[] },
  languageId: string,
): boolean {
  return params.isAdmin || params.memberships.some((membership) => membership.languageId === languageId);
}
