'use server';

import { revalidatePath } from 'next/cache';
import { returnRefusals } from '@/lib/return-refusals';
import { authorize, ForbiddenError, NOT_ON_TEAM, orRefuse } from '@/lib/authorize';
import { parseInput } from '@/lib/validation';
import { languageScopeSchema } from '@/domain/user-language/user-language.types';
import { getDocumentSourceProjectId } from '@/domain/document/document.repository';
import {
  createStandardTranslation,
  deleteStandardTranslation,
  getMoveConflict,
  listEditorEntries,
  moveStandardTranslationToGeneral,
  updateStandardTranslation,
} from './standard-translation.repository';
import { authorizeEntry } from './standard-translation.permissions';
import {
  createStandardTranslationSchema,
  documentEntriesSchema,
  moveStandardTranslationSchema,
  updateStandardTranslationSchema,
} from './standard-translation.types';

/**
 * A language's dictionary is its whole team's: every member writes it, in any
 * role, and admins write every language's. An existing entry is checked by
 * `authorizeEntry`, against its stored language, never one from the input.
 *
 * Reads for the page happen in its server component, after
 * `resolveInstructionsAccess`; only the move dialog's read is here.
 *
 * What a person can run into (a source that already has an entry, an entry
 * someone else just deleted) comes back as a refusal: production builds hide
 * a thrown error's message from the browser.
 */
const PAGE_PATH = '/standard-translations';

export async function createStandardTranslationAction(input: unknown) {
  return returnRefusals('createStandardTranslationAction', async () => {
    const { languageId } = parseInput(languageScopeSchema, input);
    const { user } = await orRefuse(authorize({ language: languageId, role: 'member' }), NOT_ON_TEAM);

    const validated = parseInput(createStandardTranslationSchema, input);
    const created = await createStandardTranslation(validated, user.id);
    revalidatePath(PAGE_PATH);
    return created;
  });
}

export async function updateStandardTranslationAction(id: string, input: unknown) {
  return returnRefusals('updateStandardTranslationAction', async () => {
    await authorize('authenticated');
    const { user } = await authorizeEntry(id);

    const validated = parseInput(updateStandardTranslationSchema, input);
    const updated = await updateStandardTranslation(id, validated, user.id);
    revalidatePath(PAGE_PATH);
    return updated;
  });
}

export async function deleteStandardTranslationAction(id: string) {
  return returnRefusals('deleteStandardTranslationAction', async () => {
    await authorize('authenticated');
    await authorizeEntry(id);

    await deleteStandardTranslation(id);
    revalidatePath(PAGE_PATH);
  });
}

/** The general entry a move would clash with, for the dialog to show beside this one. */
export async function getStandardTranslationMoveConflictAction(id: string) {
  return returnRefusals('getStandardTranslationMoveConflictAction', async () => {
    await authorize('authenticated');
    await authorizeEntry(id);

    return await getMoveConflict(id);
  });
}

export async function moveStandardTranslationToGeneralAction(id: string, input: unknown) {
  return returnRefusals('moveStandardTranslationToGeneralAction', async () => {
    await authorize('authenticated');
    const { user } = await authorizeEntry(id);

    const { keep } = parseInput(moveStandardTranslationSchema, input);
    const kept = await moveStandardTranslationToGeneral(id, keep, user.id);
    revalidatePath(PAGE_PATH);
    return kept;
  });
}

/**
 * The standard translations a document's editor highlights and checks: the
 * language's general entries and the document's project's, for the team of
 * that language (and admins), who are also the ones who may change them.
 *
 * Someone outside the team may still open the editor: for them it answers
 * null rather than failing, so the editor can tell "none for you" from an
 * error, whose message production builds don't pass on.
 */
export async function getStandardTranslationsForDocumentAction(input: unknown) {
  const { documentId, languageId } = parseInput(documentEntriesSchema, input);
  try {
    await authorize({ language: languageId, role: 'member' });
  } catch (error) {
    if (error instanceof ForbiddenError) return null;
    throw error;
  }

  return listEditorEntries(languageId, await getDocumentSourceProjectId(documentId));
}
