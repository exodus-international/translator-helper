'use server';

import type { Refusal } from '@/lib/action-refusal';
import { authorize } from '@/lib/authorize';
import prisma from '@/lib/db';
import { returnRefusals } from '@/lib/return-refusals';
import { type SessionUser } from '@/lib/session';
import type { AudioFile } from '@/generated/prisma/client';
import { Role } from '@/generated/prisma/enums';
import { createActivityLog } from '../activity-log/activity-log.repository';
import { assertCanEditDocumentVersion } from '../document-version/document-version.permissions';
import { getUserRoleForLanguage } from '../user-language/user-language.repository';
import { getLatestAudioFileForVersion } from './audio.repository';
import {
  advanceJob,
  getAudioReadiness,
  getTranscript,
  getTranscriptState,
  keepTranscript,
  saveTranscript,
  startGeneration,
} from './audio.service';
import type {
  AudioFileView,
  AudioGenerationOutcome,
  AudioReadiness,
  AudioTranscriptState,
  AudioTranscriptView,
  AudioTranscriptWriteOutcome,
} from './audio.types';

export async function getLatestAudioFileAction(documentVersionId: string): Promise<AudioFileView | null> {
  await authorize('authenticated');
  const audioFile = await getLatestAudioFileForVersion(documentVersionId);
  return audioFile ? toView(audioFile) : null;
}

/** Polled by the review page while a generation is pending. */
export async function advanceAudioJobAction(audioFileId: string): Promise<AudioFileView | null> {
  await authorize('authenticated');
  const audioFile = await advanceJob(audioFileId);
  return audioFile ? toView(audioFile) : null;
}

/** Used by the deploy guard to decide whether to warn before deploying. */
export async function getAudioReadinessAction(documentVersionId: string): Promise<AudioReadiness> {
  await authorize('authenticated');
  return getAudioReadiness(documentVersionId);
}

/**
 * Regenerate (or retry) audio for a version. Allowed for whoever may edit
 * the version; works from any status, and always creates a new record.
 */
export async function regenerateAudioAction(documentVersionId: string): Promise<AudioGenerationOutcome | Refusal> {
  return returnRefusals('regenerateAudioAction', async () => {
    const { user } = await authorize('authenticated');
    await assertCanEditDocumentVersion(documentVersionId, user);
    return startGeneration(documentVersionId, user.id, { trigger: 'regeneration' });
  });
}

/**
 * What the Audio text tab renders: the SSML that would be sent to Azure for
 * this version right now. Null when the document gets no audio at all, which
 * is also how the editor decides whether to offer the tab.
 */
export async function getAudioTranscriptAction(documentVersionId: string): Promise<AudioTranscriptView | null> {
  const { user } = await authorize('authenticated');
  return transcriptView(documentVersionId, user);
}

async function transcriptView(documentVersionId: string, user: SessionUser): Promise<AudioTranscriptView | null> {
  const transcript = await getTranscript(documentVersionId);
  if (!transcript) return null;

  const permission = await transcriptPermission(documentVersionId, user);
  return {
    ssml: transcript.ssml,
    state: transcript.state,
    source: transcript.source,
    canEdit: permission.canEdit,
    readOnlyReason: permission.reason,
  };
}

/** Whether this version's transcript is generated, edited, or edited before the text moved. */
export async function getAudioTranscriptStateAction(documentVersionId: string): Promise<AudioTranscriptState> {
  await authorize('authenticated');
  return getTranscriptState(documentVersionId);
}

/**
 * Stores hand-edited SSML. The next generation sends exactly this.
 *
 * `expectedOverride` is what the tab was last shown: null when it was showing
 * a transcript derived from the document, the stored SSML when it was showing
 * an override. The write is refused when that is no longer what is stored,
 * because there is one override per version and no history of it, so a second
 * writer would erase the first without either of them seeing it happen.
 */
export async function saveAudioTranscriptAction(
  documentVersionId: string,
  ssml: string,
  expectedOverride: string | null,
): Promise<AudioTranscriptWriteOutcome | Refusal> {
  return returnRefusals('saveAudioTranscriptAction', async () => {
    const { user } = await authorize('authenticated');
    await assertCanEditDocumentVersion(documentVersionId, user);

    if (!(await saveTranscript(documentVersionId, ssml, expectedOverride))) {
      return { status: 'conflict', current: await transcriptView(documentVersionId, user) };
    }

    await createActivityLog({
      documentVersionId,
      userId: user.id,
      action: 'audio_transcript_edited',
      details: { characters: ssml.length },
    });
    return { status: 'saved' };
  });
}

/**
 * Answers the conflict prompt with "keep mine": the hand-edited SSML stays and
 * the tab stops saying the document moved on. Rebuilding from the document is
 * the other answer, and it is just a reset.
 */
export async function keepAudioTranscriptAction(documentVersionId: string): Promise<void | Refusal> {
  return returnRefusals('keepAudioTranscriptAction', async () => {
    const { user } = await authorize('authenticated');
    await assertCanEditDocumentVersion(documentVersionId, user);

    await keepTranscript(documentVersionId);
    await createActivityLog({
      documentVersionId,
      userId: user.id,
      action: 'audio_transcript_kept',
    });
  });
}

/**
 * Drops the override so the transcript goes back to being derived from the
 * document. Guarded the same way a save is: dropping an override someone else
 * wrote while this tab was open is the worst of the two ways to lose it.
 */
export async function resetAudioTranscriptAction(
  documentVersionId: string,
  expectedOverride: string | null,
): Promise<AudioTranscriptWriteOutcome | Refusal> {
  return returnRefusals('resetAudioTranscriptAction', async () => {
    const { user } = await authorize('authenticated');
    await assertCanEditDocumentVersion(documentVersionId, user);

    if (!(await saveTranscript(documentVersionId, null, expectedOverride))) {
      return { status: 'conflict', current: await transcriptView(documentVersionId, user) };
    }

    await createActivityLog({
      documentVersionId,
      userId: user.id,
      action: 'audio_transcript_reset',
    });
    return { status: 'saved' };
  });
}

/**
 * Whether this reader may change the transcript, and if not, why not, in words
 * meant for them. Editing a transcript is the same right as editing the
 * version, so the throwing check is the authority; this only turns its refusal
 * into something worth reading.
 */
async function transcriptPermission(
  documentVersionId: string,
  user: SessionUser,
): Promise<{ canEdit: boolean; reason?: string }> {
  try {
    await assertCanEditDocumentVersion(documentVersionId, user);
    return { canEdit: true };
  } catch {
    if (user.role === Role.ADMIN) return { canEdit: false, reason: 'This document cannot be edited.' };

    const version = await prisma.documentVersion.findUnique({
      where: { id: documentVersionId },
      select: { language: { select: { id: true, name: true } } },
    });
    if (!version) return { canEdit: false, reason: 'This document cannot be edited.' };

    const assigned = (await getUserRoleForLanguage(user.id, version.language.id)) !== null;
    return {
      canEdit: false,
      reason: assigned
        ? 'You cannot edit this document, so its audio text is read-only.'
        : `You are not assigned to ${version.language.name}. Ask an admin to add the language to your profile.`,
    };
  }
}

function toView(audioFile: AudioFile): AudioFileView {
  return {
    id: audioFile.id,
    status: audioFile.status,
    provider: audioFile.provider,
    voice: audioFile.voice,
    sourceVersion: audioFile.sourceVersion,
    url: audioFile.url,
    durationMs: audioFile.durationMs,
    sizeBytes: audioFile.sizeBytes,
    errorMessage: audioFile.errorMessage,
    createdAt: audioFile.createdAt.toISOString(),
    updatedAt: audioFile.updatedAt.toISOString(),
  };
}
