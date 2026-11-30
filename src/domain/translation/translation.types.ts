import { z } from 'zod';
import { TRANSLATION_EXCERPT_LIMIT, TRANSLATION_GUIDANCE_LIMIT } from './translation-excerpt.constants';

export const translateDocumentSchema = z.object({
  documentTitle: z.string().min(1),
  sourceLanguageName: z.string().min(1),
  targetLanguageId: z.string().uuid(),
  sourceContent: z.string().min(1),
  currentTranslation: z.string().optional(),
  originalFilename: z.string().optional(),
});


export const translateExcerptSchema = z.object({
  versionId: z.string().uuid(),
  sourceText: z.string().trim().min(1).max(TRANSLATION_EXCERPT_LIMIT),
  guidance: z.string().trim().max(TRANSLATION_GUIDANCE_LIMIT).optional(),
});
