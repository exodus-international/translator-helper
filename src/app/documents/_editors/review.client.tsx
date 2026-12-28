'use client';

import { actionErrorMessage } from '@/lib/action-error';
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
import { isRefusal, throwIfRefused } from '@/lib/action-refusal';
import { useActiveLanguage, useAnalyticsProjectGroup } from '@/components/analytics-project-group';
import { ScriptureProvider } from '@/components/editor/scripture-context';
import { StandardProvider } from '@/components/editor/standard-context';
import type { SourceTranslationViewerHandle } from '@/components/source-translation-viewer';
import { canReviewClient, isAdminClient } from '@/lib/permissions-client';
import { SessionUser } from '@/lib/session';
import { useEditorStore } from '@/lib/stores/editor-provider';
import { DocumentStatus } from '@/generated/prisma/enums';
import { Download, FileCheck, FilePlus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';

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
}: ReviewClientProps) {
  useAnalyticsProjectGroup(document?.sourceProject?.id, document?.sourceProject?.name);
  useActiveLanguage(targetLanguage?.code, targetLanguage?.name);
  const viewerRef = useRef<SourceTranslationViewerHandle>(null);
  const showTranslationEditor = useCallback(() => viewerRef.current?.enterTranslationEditMode(), []);

  // Reviewers check Scripture too; only a review they can edit lets the panel change the text.
  // This is the status the page opened with; the editor keeps it current as the status changes.
  return (
    <ScriptureProvider
      languageCode={targetLanguage?.code}
      languageName={targetLanguage?.name}
      sourceContent={sourceVersion?.content ?? ''}
      editable={initialTargetVersion.status === DocumentStatus.PENDING_REVIEW}
      requestEditor={showTranslationEditor}
    >
      <StandardProvider
        documentId={document.id}
        language={
            targetLanguage
              ? { id: initialTargetVersion.languageId, code: targetLanguage.code, name: targetLanguage.name }
              : null
          }
        sourceContent={sourceVersion?.content ?? ''}
        requestEditor={showTranslationEditor}
        editable={initialTargetVersion.status === DocumentStatus.PENDING_REVIEW}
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
          canChangeStatus={canChangeStatus}
          audioTextVersionId={audioTextVersionId}
          variant="review"
          targetLanguageName={targetLanguage?.name ?? null}
          canEditSource={(tv) => isAdminClient(user) && !isApprovedOrLater(tv)}
          canCreateSuggestions={(tv) => canReviewClient(user) && !isApprovedOrLater(tv)}
          disableReopen={(tv) => isApprovedOrLater(tv)}
          reviewConfig={{
            canEdit: (tv) => tv?.status === DocumentStatus.PENDING_REVIEW,
            renderEditActions: ({ exitEditMode }) => <ReviewEditActions exitEditMode={exitEditMode} />,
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
              toast.error(actionErrorMessage(error, 'Failed to edit suggestion'));
            }
          }}
          hideDetails
          sidebarActions={<ReviewWorkflowActions document={document} />}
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
      </StandardProvider>
    </ScriptureProvider>
  );
}

// ──────────────────────────────────────────────────────────────────────
// Review workflow — rendered by the editor inside the Document info panel,
// under the status field it moves.
// ──────────────────────────────────────────────────────────────────────

function ReviewWorkflowActions({ document }: { document: any }) {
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
      toast.error(actionErrorMessage(error, 'Failed to toggle label'));
    } finally {
      setLabelLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-card p-3">
      {targetVersion?.status === DocumentStatus.PENDING_REVIEW && (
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
  const targetVersion = useEditorStore((s) => s.targetVersion);
  const content = useEditorStore((s) => s.content);
  const setContent = useEditorStore((s) => s.setContent);
  const setTargetVersion = useEditorStore((s) => s.setTargetVersion);
  const isAnyLoading = useEditorStore((s) => s.isAnyLoading());
  const [loading, setLoading] = useState(false);

  const handleSave = async () => {
    if (!targetVersion) return;
    setLoading(true);
    try {
      const updated = throwIfRefused(await updateDocumentVersionAction(targetVersion.id, { content }));
      setTargetVersion(updated);
      capture('translation_saved', { context: 'review_edit' });
      toast.success('Changes saved successfully!');
      exitEditMode();
    } catch (error: any) {
      toast.error(actionErrorMessage(error, 'Failed to save changes'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex gap-2">
      <Button onClick={handleSave} disabled={loading || isAnyLoading}>
        Save Changes
      </Button>
      <Button
        variant="outline"
        onClick={() => {
          setContent(targetVersion?.content || '');
          exitEditMode();
        }}
      >
        Cancel
      </Button>
    </div>
  );
}
