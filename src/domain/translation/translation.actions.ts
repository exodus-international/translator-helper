'use server';

import { DocumentStatus } from '@/generated/prisma/enums';
import { getMachineTranslation } from '@/domain/auto-translation/auto-translation.repository';
import { assertCanEditDocumentVersionContent } from '@/domain/document-version/document-version.permissions';
import { authorize } from '@/lib/authorize';
import { translateDocument } from './translation.document';
import { promptFormatFor } from './translation.prompt';
import { TranslationApiError } from './translation.service';
import { translateExcerptSchema } from './translation.types';

export async function translateDocumentAction(input: unknown) {
  await authorize('authenticated');

  const { translatedContent, notices } = await translateDocument(input);
  return { translatedContent, notices };
}

export async function suggestReviewTranslationAction(input: unknown) {
  const { user } = await authorize('authenticated');
  const { versionId, sourceText, guidance } = translateExcerptSchema.parse(input);
  const { version, isSourceEnglish } = await assertCanEditDocumentVersionContent(versionId, user, { directEdit: true });

  if (
    isSourceEnglish ||
    version.status !== DocumentStatus.PENDING_REVIEW ||
    promptFormatFor(version.document.originalFilename) !== 'markdown'
  ) {
    return { ok: false, message: 'Open an AI draft in review to generate an alternative.' } as const;
  }
  await authorize({ language: version.languageId, role: 'reviewer' });
  const draft = await getMachineTranslation(version.id);
  if (!draft?.machineContent) {
    return { ok: false, message: 'This translation has no original AI draft.' } as const;
  }

  try {
    const { translatedContent, notices, model } = await translateDocument(
      {
        documentTitle: version.document.title,
        sourceLanguageName: 'English',
        targetLanguageId: version.languageId,
        sourceContent: sourceText,
        originalFilename: version.document.originalFilename ?? undefined,
      },
      { signal: AbortSignal.timeout(30_000), excerpt: { guidance } },
    );
    return { ok: true, text: translatedContent, notices, model } as const;
  } catch (error) {
    const busy = error instanceof TranslationApiError && error.status === 429;
    return {
      ok: false,
      message: busy ? 'The translation service is busy. Try again shortly.' : 'Couldn’t generate an alternative. Try again.',
    } as const;
  }
}
