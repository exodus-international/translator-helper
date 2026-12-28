'use server';

import { RefusedError } from '@/lib/action-refusal';
import { returnRefusals } from '@/lib/return-refusals';
import { ADMIN_WITHOUT_PROJECT, authorize, NOT_ON_TEAM, orRefuse } from '@/lib/authorize';
import { SuggestionStatus, SuggestionType } from '@/generated/prisma/enums';
import { applyTextEditAtRange, offsetsToRange, rangeToOffsets } from '@/lib/text-range';
import { revalidatePath } from 'next/cache';
import { createActivityLog } from '../activity-log/activity-log.repository';
import { getDocumentVersionById, updateDocumentVersion } from '../document-version/document-version.repository';
import { assertCanEditDocumentVersionContent } from '../document-version/document-version.permissions';
import { resolveTranslationProject } from '../document-version/resolve-translation-project';
import { createApplySuggestion, refuseClosedSuggestion } from './suggestion.apply';
import { REVIEWER_ROLE_NEEDED, reviewerRoleNeededMessage } from './suggestion.refusal';
import { getProjectManagers } from '../user-language/user-language.repository';
import { notifySuggestionAdded, notifySuggestionReply } from '../notification/notification.service';
import {
  applySuggestionSchema,
  createSuggestionReplySchema,
  createSuggestionSchema,
  dismissSuggestionSchema,
  editSuggestionSchema,
  getSuggestionsSchema,
  reopenSuggestionSchema,
} from './suggestion.types';
import {
  createSuggestion,
  createSuggestionReply,
  getSuggestionById,
  getSuggestionsByDocumentVersion,
  updateSuggestionContent,
  updateSuggestionStatus,
} from './suggestion.repository';

function truncate(text: string, max = 80) {
  return text.length > max ? text.slice(0, max) + '…' : text;
}

export async function getSuggestionsByDocumentVersionAction(documentVersionId: unknown, filters?: unknown) {
  await authorize('authenticated');
  const validated = getSuggestionsSchema.parse({ documentVersionId, filters });
  return await getSuggestionsByDocumentVersion(validated.documentVersionId, validated.filters);
}

export async function createSuggestionAction(input: unknown) {
  return returnRefusals('createSuggestionAction', async () => {
    const { user } = await authorize('authenticated');
    const validated = createSuggestionSchema.parse(input);

    const { version, translationProject } = await resolveTranslationProject(validated.documentVersionId);

    // The review page offers suggestions to everyone, so a translator reaches this
    // check in normal use.
    if (translationProject) {
      await orRefuse(authorize({ project: translationProject.id, role: 'reviewer' }), async () => {
        const managers = await getProjectManagers(translationProject.id);
        // The managers' emails are for the reader; the log does without them.
        return new RefusedError(reviewerRoleNeededMessage(managers), REVIEWER_ROLE_NEEDED);
      });
    } else {
      await orRefuse(authorize('admin'), ADMIN_WITHOUT_PROJECT);
    }

    // Validate that proposedText is provided for CHANGE type
    if (validated.type === SuggestionType.CHANGE && !validated.proposedText) {
      throw new Error('Proposed text is required for CHANGE type suggestions');
    }

    // Validate that proposedText is not provided for COMMENT type
    if (validated.type === SuggestionType.COMMENT && validated.proposedText) {
      throw new Error('Proposed text should not be provided for COMMENT type suggestions');
    }

    // The words the suggestion is made on, kept so its range can follow them
    // through later edits and applying can tell when they were rewritten.
    const { startLine, startColumn, endLine, endColumn } = validated;
    const offsets =
      startLine != null && startColumn != null && endLine != null && endColumn != null
        ? rangeToOffsets(version.content, { startLine, startColumn, endLine, endColumn })
        : null;

    const suggestion = await createSuggestion({
      ...validated,
      anchorText: offsets ? version.content.slice(offsets.start, offsets.end) : null,
      comment: validated.comment ?? '',
      userId: user.id,
      startLine: validated.startLine ?? null,
      startColumn: validated.startColumn ?? null,
      endLine: validated.endLine ?? null,
      endColumn: validated.endColumn ?? null,
      proposedText: validated.proposedText || null,
    });

    await createActivityLog({
      documentVersionId: validated.documentVersionId,
      userId: user.id,
      action: 'created_suggestion',
      details: {
        suggestionId: suggestion.id,
        type: validated.type,
        startLine: validated.startLine ?? null,
        endLine: validated.endLine ?? null,
        comment: validated.comment ? truncate(validated.comment) : null,
      },
    });

    await notifySuggestionAdded({
      suggestionId: suggestion.id,
      versionId: validated.documentVersionId,
      actorId: user.id,
      type: validated.type,
      comment: validated.comment ?? null,
    });

    revalidatePath('/documents/[project]/[slug]/[lang]', 'page');

    return suggestion;
  });
}

/** Applying a suggestion as the app wires it: the real repository writes. */
const applySuggestion = createApplySuggestion({
  updateVersion: updateDocumentVersion,
  markApplied: (suggestionId, originalText, appliedRange) =>
    updateSuggestionStatus(suggestionId, SuggestionStatus.APPLIED, null, originalText, appliedRange),
  log: createActivityLog,
  revalidateDocumentPage: () => revalidatePath('/documents/[project]/[slug]/[lang]', 'page'),
});

export async function applySuggestionAction(input: unknown) {
  return returnRefusals('applySuggestionAction', async () => {
    const { user } = await authorize('authenticated');
    const validated = applySuggestionSchema.parse(input);

    const suggestion = await getSuggestionById(validated.suggestionId);
    if (!suggestion) {
      throw new Error('Suggestion not found');
    }

    const { version: documentVersion, translationProject } = await resolveTranslationProject(suggestion.documentVersionId);

    if (translationProject) {
      await orRefuse(authorize({ project: translationProject.id, role: 'translator' }), NOT_ON_TEAM);
    } else {
      await orRefuse(authorize('admin'), ADMIN_WITHOUT_PROJECT);
    }

    // Applying rewrites the version's text, so it answers to the same rule as
    // editing it: no changes to APPROVED or DEPLOYED text except by an admin.
    await assertCanEditDocumentVersionContent(suggestion.documentVersionId, user);

    return applySuggestion({
      suggestion,
      versionId: suggestion.documentVersionId,
      content: documentVersion.content,
      currentVersion: documentVersion,
      actorId: user.id,
    });
  });
}

export async function dismissSuggestionAction(input: unknown) {
  return returnRefusals('dismissSuggestionAction', async () => {
    const { user } = await authorize('authenticated');
    const validated = dismissSuggestionSchema.parse(input);

    // Get suggestion
    const suggestion = await getSuggestionById(validated.suggestionId);
    if (!suggestion) {
      throw new Error('Suggestion not found');
    }

    const { translationProject } = await resolveTranslationProject(suggestion.documentVersionId);

    if (translationProject) {
      await orRefuse(authorize({ project: translationProject.id, role: 'translator' }), NOT_ON_TEAM);
    } else {
      await orRefuse(authorize('admin'), ADMIN_WITHOUT_PROJECT);
    }

    // Already dismissed: a retried request, or someone else got there first.
    // Either way the outcome the caller asked for holds, so nothing is written.
    if (suggestion.status === SuggestionStatus.DISMISSED) {
      return suggestion;
    }
    if (suggestion.status !== SuggestionStatus.OPEN) {
      return refuseClosedSuggestion();
    }

    // Update suggestion status
    const updated = await updateSuggestionStatus(
      validated.suggestionId,
      SuggestionStatus.DISMISSED,
      validated.dismissedReason,
    );

    await createActivityLog({
      documentVersionId: suggestion.documentVersionId,
      userId: user.id,
      action: 'dismissed_suggestion',
      details: {
        suggestionId: suggestion.id,
        type: suggestion.type,
        startLine: suggestion.startLine ?? null,
        endLine: suggestion.endLine ?? null,
        comment: suggestion.comment ? truncate(suggestion.comment) : null,
      },
    });

    revalidatePath('/documents/[project]/[slug]/[lang]', 'page');

    return updated;
  });
}

export async function reopenSuggestionAction(input: unknown) {
  return returnRefusals('reopenSuggestionAction', async () => {
    const { user } = await authorize('authenticated');
    const validated = reopenSuggestionSchema.parse(input);

    const suggestion = await getSuggestionById(validated.suggestionId);
    if (!suggestion) {
      throw new Error('Suggestion not found');
    }

    if (suggestion.status === SuggestionStatus.OPEN) {
      throw new Error('Suggestion is already open');
    }

    const { version: documentVersion, translationProject } = await resolveTranslationProject(suggestion.documentVersionId);

    if (translationProject) {
      await orRefuse(authorize({ project: translationProject.id, roles: ['reviewer', 'translator'] }), NOT_ON_TEAM);
    } else {
      await orRefuse(authorize('admin'), ADMIN_WITHOUT_PROJECT);
    }

    // If this was an APPLIED CHANGE suggestion with stored originalText, revert the content
    if (
      suggestion.status === SuggestionStatus.APPLIED &&
      suggestion.type === SuggestionType.CHANGE &&
      suggestion.originalText != null &&
      suggestion.proposedText != null
    ) {
      const currentContent = documentVersion.content;
      // The range has followed the proposed text since it was applied. Put the
      // old text back there, and only fall back to the first place the proposed
      // text appears for a change applied before ranges were kept up to date.
      const { startLine, startColumn, endLine, endColumn } = suggestion;
      const applied =
        startLine != null && startColumn != null && endLine != null && endColumn != null
          ? { startLine, startColumn, endLine, endColumn }
          : null;
      const offsets = applied && rangeToOffsets(currentContent, applied);
      const holdsProposedText = offsets != null && currentContent.slice(offsets.start, offsets.end) === suggestion.proposedText;
      const revertedContent = holdsProposedText
        ? applyTextEditAtRange(currentContent, applied!, suggestion.originalText)
        : currentContent.replace(suggestion.proposedText, suggestion.originalText);
      const revertedRange = holdsProposedText
        ? offsetsToRange(revertedContent, offsets.start, offsets.start + suggestion.originalText.length)
        : undefined;

      if (revertedContent !== currentContent) {
        // Reverting rewrites the version's text: the edit rule applies, so
        // approved or deployed text stays as it is. A reopen that writes no
        // text is not frozen.
        await assertCanEditDocumentVersionContent(suggestion.documentVersionId, user);

        const updatedVersion = await updateDocumentVersion(suggestion.documentVersionId, revertedContent, user.id);

        // Clear originalText, set status to OPEN and point at the restored text
        await updateSuggestionStatus(validated.suggestionId, SuggestionStatus.OPEN, null, null, revertedRange);

        await createActivityLog({
          documentVersionId: suggestion.documentVersionId,
          userId: user.id,
          action: 'reopened_suggestion',
          details: {
            suggestionId: suggestion.id,
            type: suggestion.type,
            reverted: true,
          },
        });

        revalidatePath('/documents/[project]/[slug]/[lang]', 'page');

        return { suggestion: await getSuggestionById(validated.suggestionId), updatedVersion };
      }
    }

    await updateSuggestionStatus(validated.suggestionId, SuggestionStatus.OPEN, null, null);

    await createActivityLog({
      documentVersionId: suggestion.documentVersionId,
      userId: user.id,
      action: 'reopened_suggestion',
      details: {
        suggestionId: suggestion.id,
        type: suggestion.type,
        reverted: false,
      },
    });

    revalidatePath('/documents/[project]/[slug]/[lang]', 'page');

    return { suggestion: await getSuggestionById(validated.suggestionId) };
  });
}

export async function editSuggestionAction(input: unknown) {
  return returnRefusals('editSuggestionAction', async () => {
    const { user } = await authorize('authenticated');
    const validated = editSuggestionSchema.parse(input);

    const suggestion = await getSuggestionById(validated.suggestionId);
    if (!suggestion) {
      throw new Error('Suggestion not found');
    }

    if (suggestion.userId !== user.id) {
      throw new Error('Forbidden: You can only edit your own suggestions');
    }

    const { translationProject } = await resolveTranslationProject(suggestion.documentVersionId);

    // Writing on a suggestion needs a seat on the language the version is in.
    if (translationProject) {
      await orRefuse(authorize({ project: translationProject.id, role: 'member' }), NOT_ON_TEAM);
    } else {
      await orRefuse(authorize('admin'), ADMIN_WITHOUT_PROJECT);
    }

    if (suggestion.status !== SuggestionStatus.OPEN) {
      return refuseClosedSuggestion();
    }

    const updated = await updateSuggestionContent(validated.suggestionId, {
      comment: validated.comment ?? '',
      proposedText: validated.proposedText ?? null,
    });

    const documentVersion = await getDocumentVersionById(suggestion.documentVersionId);

    await createActivityLog({
      documentVersionId: suggestion.documentVersionId,
      userId: user.id,
      action: 'edited_suggestion',
      details: {
        suggestionId: suggestion.id,
        comment: validated.comment ? truncate(validated.comment) : null,
      },
    });

    if (documentVersion) {
      revalidatePath('/documents/[project]/[slug]/[lang]', 'page');
    }

    return updated;
  });
}

export async function createSuggestionReplyAction(input: unknown) {
  return returnRefusals('createSuggestionReplyAction', async () => {
    const { user } = await authorize('authenticated');
    const validated = createSuggestionReplySchema.parse(input);

    // Verify suggestion exists
    const suggestion = await getSuggestionById(validated.suggestionId);
    if (!suggestion) {
      throw new Error('Suggestion not found');
    }

    const { translationProject } = await resolveTranslationProject(suggestion.documentVersionId);

    // Writing on a suggestion needs a seat on the language the version is in.
    if (translationProject) {
      await orRefuse(authorize({ project: translationProject.id, role: 'member' }), NOT_ON_TEAM);
    } else {
      await orRefuse(authorize('admin'), ADMIN_WITHOUT_PROJECT);
    }

    const reply = await createSuggestionReply({
      suggestionId: validated.suggestionId,
      userId: user.id,
      content: validated.content,
    });

    await notifySuggestionReply({ suggestionId: validated.suggestionId, actorId: user.id, content: validated.content });

    return reply;
  });
}