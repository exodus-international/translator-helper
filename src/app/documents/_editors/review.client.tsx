'use client';

import { ActivityLog } from '@/components/activity-log';
import { cn } from '@/lib/utils';
import { AudioStatus } from '@/components/audio-status';
import { GitHubStatus } from '@/components/github-status';
import { Button } from '@/components/ui/button';
import { DocumentEditor } from '@/components/document-editor';
import { MarkdownGuide } from '@/components/markdown-guide';
import { updateDocumentVersionAction } from '@/domain/document-version/document-version.actions';
import { toggleDocumentLabelAction } from '@/domain/document/document.actions';
import { editSuggestionAction } from '@/domain/suggestion/suggestion.actions';
import { capture } from '@/lib/analytics';
import { isRefusal } from '@/lib/action-refusal';
import { useActiveLanguage, useAnalyticsProjectGroup } from '@/components/analytics-project-group';
import { ScriptureProvider } from '@/components/editor/scripture-context';
import type { SourceTranslationViewerHandle } from '@/components/source-translation-viewer';
import { canReviewClient, isAdminClient } from '@/lib/permissions-client';
import { SessionUser } from '@/lib/session';
import { useEditorStore, useEditorStoreApi } from '@/lib/stores/editor-provider';
import { DocumentStatus } from '@/generated/prisma/enums';
import { Download, FileCheck, FilePlus, Save } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';
import { reviewEditControls, type ReviewEditing } from './review-editing';

interface ReviewClientProps {
  document: any;
  sourceVersion: any;
  targetVersion: any;
  targetLanguage?: { code: string; name: string } | null;
  translationProjectId?: string | null;
  user: SessionUser;
  /** Resolved on the server against this version's language. */
  canDeploy: boolean;
  /** On this language's team, or an administrator. */
  canChangeStatus: boolean;
  /** Set when this document gets audio; enables the Audio text tab. */
  audioTextVersionId?: string | null;
  initialSuggestions?: any[];
  /** How a review edits the text in place; see `ReviewEditing`. */
  reviewEditing?: ReviewEditing;
  /** The model's draft this text started from, when it did. */
  machineTranslation?: { content: string; model: string | null } | null;
}

const isApprovedOrLater = (tv: any) => tv?.status === DocumentStatus.APPROVED || tv?.status === DocumentStatus.DEPLOYED;

function getDownloadFilename(document: any): string {
  return document.originalFilename || `${document.slug}.md`;
}

export default function ReviewClient({
  document,
  sourceVersion,
  targetVersion: initialTargetVersion,
  targetLanguage,
  translationProjectId = null,
  user,
  canDeploy,
  canChangeStatus,
  audioTextVersionId = null,
  initialSuggestions = [],
  reviewEditing = 'scripture',
  machineTranslation = null,
}: ReviewClientProps) {
  useAnalyticsProjectGroup(document?.sourceProject?.id, document?.sourceProject?.name);
  useActiveLanguage(targetLanguage?.code, targetLanguage?.name);
  const readOnlyAiReview = !!machineTranslation && reviewEditing === 'none';
  const viewerRef = useRef<SourceTranslationViewerHandle>(null);
  const showTranslationEditor = useCallback(() => viewerRef.current?.enterTranslationEditMode(), []);

  // Reviewers check Scripture too; only a review they can edit lets the panel change the text.
  // This is the status the page opened with; the editor keeps it current as the status changes.
  return (
    <ScriptureProvider
      languageCode={targetLanguage?.code}
      languageName={targetLanguage?.name}
      sourceContent={sourceVersion?.content ?? ''}
      editable={reviewEditControls(initialTargetVersion.status, reviewEditing).canEdit}
      requestEditor={showTranslationEditor}
    >
      <DocumentEditor
        viewerRef={viewerRef}
        document={document}
        sourceVersion={sourceVersion}
        targetVersion={initialTargetVersion}
        initialSuggestions={initialSuggestions}
        translationProjectId={translationProjectId}
        targetLanguageId={initialTargetVersion.languageId ?? ''}
        user={user}
        canDeploy={canDeploy}
        canChangeStatus={canChangeStatus && !readOnlyAiReview}
        readOnlyReview={readOnlyAiReview}
        audioTextVersionId={audioTextVersionId}
        variant="review"
        targetLanguageName={targetLanguage?.name ?? null}
        canEditSource={(tv) => isAdminClient(user) && !isApprovedOrLater(tv)}
        canCreateSuggestions={(tv) => !readOnlyAiReview && canReviewClient(user) && !isApprovedOrLater(tv)}
        disableReopen={(tv) => isApprovedOrLater(tv)}
        reviewConfig={{
          canEdit: (tv) => reviewEditControls(tv?.status, reviewEditing).canEdit,
          showEditButton: (tv) => reviewEditControls(tv?.status, reviewEditing).showEditButton,
          renderEditActions: ({ exitEditMode }) => <ReviewEditActions exitEditMode={exitEditMode} />,
          machineTranslation,
        }}
        onEditSuggestion={async (suggestionId, data) => {
          try {
            const result = await editSuggestionAction({ suggestionId, comment: data.comment, proposedText: data.proposedText });
            if (isRefusal(result)) {
              toast.error(result.refused.message);
              return;
            }
            capture('suggestion_edited');
            toast.success('Suggestion updated!');
          } catch (error: any) {
            toast.error(error.message || 'Failed to edit suggestion');
          }
        }}
        hideDetails
        sidebarActions={<ReviewWorkflowActions document={document} readOnly={readOnlyAiReview} />}
        sidebarSummary={
          <>
            <AudioStatus
              documentVersionId={initialTargetVersion.id}
              currentVersion={initialTargetVersion.version}
              status={initialTargetVersion.status}
              compact
            />
            <GitHubStatus
              documentVersionId={initialTargetVersion.id}
              isDeployed={initialTargetVersion.status === DocumentStatus.DEPLOYED}
              compact
            />
          </>
        }
        sidebarDetails={
          <>
            <AudioStatus
              documentVersionId={initialTargetVersion.id}
              currentVersion={initialTargetVersion.version}
              status={initialTargetVersion.status}
              frame="section"
            />
            <GitHubStatus
              documentVersionId={initialTargetVersion.id}
              isDeployed={initialTargetVersion.status === DocumentStatus.DEPLOYED}
              frame="section"
            />
            {(initialTargetVersion.activityLogs?.length ?? 0) > 0 && (
              <ActivityLog entries={initialTargetVersion.activityLogs} frame="section" />
            )}
          </>
        }
        sidebarDetailsDefaultOpen={initialTargetVersion.status === DocumentStatus.DEPLOYED}
      />
    </ScriptureProvider>
  );
}

// ──────────────────────────────────────────────────────────────────────
// Review workflow — rendered by the editor inside the Document info panel,
// under the status field it moves.
// ──────────────────────────────────────────────────────────────────────

function ReviewWorkflowActions({ document, readOnly }: { document: any; readOnly: boolean }) {
  const router = useRouter();
  const targetVersion = useEditorStore((s) => s.targetVersion);
  const content = useEditorStore((s) => s.content);
  const isAnyLoading = useEditorStore((s) => s.isAnyLoading());

  const [labelLoading, setLabelLoading] = useState(false);
  const [waitingForFinalLabel, setWaitingForFinalLabel] = useState(
    document.labels?.includes('Waiting for final label') || false,
  );

  const handleDownload = () => {
    try {
      const blob = new Blob([content], { type: 'text/markdown' });
      const url = URL.createObjectURL(blob);
      const a = window.document.createElement('a');
      a.href = url;
      a.download = getDownloadFilename(document);
      a.click();
      URL.revokeObjectURL(url);
      capture('document_downloaded', { status: targetVersion?.status });
      toast.success('Document downloaded as ' + getDownloadFilename(document));
    } catch {
      toast.error('Failed to download document');
    }
  };

  const handleToggleWaitingForFinalLabel = async () => {
    setLabelLoading(true);
    try {
      const updated = await toggleDocumentLabelAction(document.id, 'Waiting for final label');
      const isOn = updated.labels.includes('Waiting for final label');
      setWaitingForFinalLabel(isOn);
      capture('document_label_toggled', { label: 'waiting_for_final' });
      toast.success(isOn ? 'Waiting for final approve label added' : 'Waiting for final approve label removed');
      router.refresh();
    } catch (error: any) {
      toast.error(error.message || 'Failed to toggle label');
    } finally {
      setLabelLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-card p-3">
      {!readOnly && targetVersion?.status === DocumentStatus.PENDING_REVIEW && (
        <Button
          size="sm"
          onClick={handleToggleWaitingForFinalLabel}
          disabled={labelLoading}
          // Not the outline variant: its dark:bg-input and dark:border-input
          // outrank an unprefixed bg-success, which left dark text on a dark
          // button in the dark theme.
          className={cn('max-md:h-11', waitingForFinalLabel && 'bg-success text-background hover:bg-success/90')}
        >
          {waitingForFinalLabel ? <FileCheck /> : <FilePlus />}
          {waitingForFinalLabel ? 'Waiting for final approval' : 'Request final approval'}
        </Button>
      )}
      {(targetVersion?.status === DocumentStatus.APPROVED || targetVersion?.status === DocumentStatus.DEPLOYED) && (
        <Button
          variant="outline"
          size="sm"
          className="w-full justify-start max-md:h-11"
          onClick={handleDownload}
          disabled={isAnyLoading}
        >
          <Download />
          Download
        </Button>
      )}
      <MarkdownGuide variant="button" />
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────
// Save/Cancel buttons rendered when in-place editing in PENDING_REVIEW
// ──────────────────────────────────────────────────────────────────────

function ReviewEditActions({ exitEditMode }: { exitEditMode: () => void }) {
  const store = useEditorStoreApi();
  const isAnyLoading = useEditorStore((s) => s.isAnyLoading());
  const [loading, setLoading] = useState(false);

  const handleSave = async () => {
    const { targetVersion, content, setTargetVersion } = store.getState();
    if (!targetVersion || loading) return;
    setLoading(true);
    try {
      const updated = await updateDocumentVersionAction(targetVersion.id, { content });
      setTargetVersion(updated);
      capture('translation_saved', { context: 'review_edit' });
      toast.success('Changes saved successfully!');
      if (store.getState().content === content) exitEditMode();
    } catch (error: any) {
      toast.error(error.message || 'Failed to save changes');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex gap-2">
      <Button
        variant="outline"
        disabled={loading}
        onClick={() => {
          const { targetVersion, setContent } = store.getState();
          setContent(targetVersion?.content ?? '');
          exitEditMode();
        }}
      >
        Cancel
      </Button>
      <Button onClick={handleSave} disabled={loading || isAnyLoading}>
        <Save data-icon="inline-start" />
        {loading ? 'Saving…' : 'Save Changes'}
      </Button>
    </div>
  );
}
