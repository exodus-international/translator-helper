'use client';

import { ReactNode, Ref, useEffect, useId } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { parseFrontmatter } from '@/lib/frontmatter';
import { useState, useMemo } from 'react';
import { ActivityLog } from '@/components/activity-log';
import { DocumentInfoCard } from '@/components/document-info-card';
import { getEditorLanguage } from '@/components/document-form/content-format';
import { EditorDialogs } from '@/components/editor-dialogs';
import { StatusDropdown } from '@/components/status-dropdown';
import { SourceTranslationViewer, SourceTranslationViewerHandle } from '@/components/source-translation-viewer';
import { useScriptureHost } from '@/components/editor/scripture-context';
import { Badge } from '@/components/ui/badge';
import {
  Stepper,
  StepperItem,
  StepperNav,
  StepperSeparator,
  StepperStatusIndicator,
  StepperTitle,
  StepperTrigger,
} from '@/components/ui/stepper';
import { DOCUMENT_STATUS_SEQUENCE, getDocumentStatusConfig } from '@/constants/document-status';
import { DocumentStatus, SuggestionStatus } from '@/generated/prisma/enums';
import { getStatusStep, isDraftPhase, isStepCompleted, isTranslationStarted } from '@/lib/document-status';
import { isAdminClient } from '@/lib/permissions-client';
import { SessionUser } from '@/lib/session';
import { useTrailStore } from '@/lib/page-trail';
import { EditorProvider, useEditorStore } from '@/lib/stores/editor-provider';
import { useAutoSave, useDraftRestoreOffer } from '@/lib/stores/hooks';
import { useStatusTransitionPending } from '@/lib/stores/status-transition';
import { buildProjectPath } from '@/domain/source-project/source-project-url';

function getContentWithoutFrontmatter(text: string) {
  try {
    const { content } = parseFrontmatter(text);
    return content;
  } catch {
    return text;
  }
}

// ──────────────────────────────────────────────────────────────
// Internal: renders <SourceTranslationViewer> wired to the store
// ──────────────────────────────────────────────────────────────

type CapFn<T = boolean> = T | ((targetVersion: any) => T);

interface ReviewConfig {
  canEdit: CapFn;
  renderEditActions: (args: { exitEditMode: () => void }) => ReactNode;
  /** Shows an Edit button on the translation pane; otherwise only the Scripture check opens the editor. */
  showEditButton?: CapFn;
  /** The model's draft this text started from: marks the pane and offers a diff against it. */
  machineTranslation?: { content: string; model: string | null } | null;
}

interface ViewerConfig {
  variant: 'review' | 'translate';
  layout?: 'default' | 'zen';
  viewerRef?: Ref<SourceTranslationViewerHandle>;
  sourceVersion: any;
  documentTitle: string;
  user: SessionUser;
  /** Resolved on the server against this version's language. */
  canDeploy: boolean;
  /** On this language's team, or an administrator: may move the version's status. */
  canChangeStatus: boolean;
  readOnlyReview?: boolean;
  canEditSource: CapFn;
  canCreateSuggestions?: CapFn;
  disableReopen?: CapFn;
  reviewConfig?: ReviewConfig;
  translationPlaceholder?: string;
  translationPreviewEmptyText?: string;
  /** Version id when this document is eligible for audio; enables the Audio text tab. */
  audioTextVersionId?: string | null;
  onEditSuggestion?: (id: string, data: { comment: string; proposedText?: string }) => Promise<void>;
  /** The editor's own controls, drawn in the document panel's header row. */
  panelActions?: ReactNode;
  /** Toggles zen mode; the panel's folded rail keeps a button for it. */
  onToggleZen?: () => void;
  /** Workflow buttons, shown above the summary rows in the panel. */
  sidebarActions?: ReactNode;
  sidebarSummary?: ReactNode;
  sidebarDetails?: ReactNode;
  sidebarDetailsDefaultOpen?: boolean;
  contentLanguage?: 'markdown' | 'yaml';
  /** No target language yet: the folded panel has to say so too. */
  targetLanguageMissing?: boolean;
}

/** "Just now" / "5m ago" / "2d ago" — as much resolution as a tile can carry. */
function shortAgo(value: unknown): string | null {
  const then = value ? new Date(value as string).getTime() : NaN;
  if (Number.isNaN(then)) return null;
  const minutes = Math.max(0, Math.round((Date.now() - then) / 60000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h ago`;
  if (minutes < 60 * 24 * 30) return `${Math.round(minutes / (60 * 24))}d ago`;
  return new Date(then).toLocaleDateString();
}

function evalCap<T>(cap: T | ((tv: any) => T), tv: any): T {
  return typeof cap === 'function' ? (cap as (tv: any) => T)(tv) : cap;
}

function EditorViewer({
  variant,
  layout = 'default',
  viewerRef,
  sourceVersion,
  documentTitle,
  user,
  canDeploy,
  canChangeStatus,
  readOnlyReview,
  canEditSource,
  canCreateSuggestions,
  disableReopen,
  reviewConfig,
  translationPlaceholder,
  translationPreviewEmptyText,
  audioTextVersionId,
  onEditSuggestion,
  sidebarActions,
  sidebarSummary,
  sidebarDetails,
  sidebarDetailsDefaultOpen,
  contentLanguage,
  panelActions,
  onToggleZen,
  targetLanguageMissing,
}: ViewerConfig) {
  const router = useRouter();
  const targetVersion = useEditorStore((s) => s.targetVersion);
  const content = useEditorStore((s) => s.content);
  const setContent = useEditorStore((s) => s.setContent);
  const suggestions = useEditorStore((s) => s.suggestions);
  const isAnyLoading = useEditorStore((s) => s.isAnyLoading());
  const openSuggestionsCount = useMemo(
    () => suggestions.filter((s) => s.status === SuggestionStatus.OPEN).length,
    [suggestions],
  );
  const wordCount = useMemo(() => (content.trim() ? content.trim().split(/\s+/).length : 0), [content]);
  const sourceEditContent = useEditorStore((s) => s.sourceEditContent);
  const setSourceEditContent = useEditorStore((s) => s.setSourceEditContent);
  const saveSource = useEditorStore((s) => s.saveSource);
  const deleteSource = useEditorStore((s) => s.deleteSource);
  const applySuggestion = useEditorStore((s) => s.applySuggestion);
  const dismissSuggestion = useEditorStore((s) => s.dismissSuggestion);
  const reopenSuggestion = useEditorStore((s) => s.reopenSuggestion);
  const createSuggestion = useEditorStore((s) => s.createSuggestion);
  const createGeneralThread = useEditorStore((s) => s.createGeneralThread);
  const replySuggestion = useEditorStore((s) => s.replySuggestion);
  const reloadSuggestions = useEditorStore((s) => s.reloadSuggestions);
  // The edit action lives outside the store, so the list is reloaded here:
  // after an edit, and after a refused one, when the list was out of date.
  const editSuggestion = useMemo(
    () =>
      onEditSuggestion &&
      (async (id: string, data: { comment: string; proposedText?: string }) => {
        await onEditSuggestion(id, data);
        await reloadSuggestions();
      }),
    [onEditSuggestion, reloadSuggestions],
  );
  const isApplyingSuggestion = useEditorStore((s) => s.loading.has('applySuggestion'));
  const isDismissingSuggestion = useEditorStore((s) => s.loading.has('dismissSuggestion'));
  const translationProjectId = useEditorStore((s) => s.translationProjectId);
  const startTranslation = useEditorStore((s) => s.startTranslation);
  const isStartingTranslation = useEditorStore((s) => s.isLoading('startTranslation'));
  const setMarkdownGuideOpen = useEditorStore((s) => s.setMarkdownGuideOpen);
  const handleStatusChange = useEditorStore((s) => s.handleStatusChange);
  const openReviewDialog = useEditorStore((s) => s.openReviewDialog);
  const documentId = useEditorStore((s) => s.documentId);
  const approvalHintId = useId();
  const statusChanging = useStatusTransitionPending(targetVersion?.id ?? '');

  const requestedTranslationView = useEditorStore((s) => s.requestedTranslationView);
  const requestTranslationView = useEditorStore((s) => s.requestTranslationView);
  const setAudioTranscriptState = useEditorStore((s) => s.setAudioTranscriptState);
  const openAssignTranslatorDialog = useEditorStore((s) => s.openAssignTranslatorDialog);
  const openAssignReviewerDialog = useEditorStore((s) => s.openAssignReviewerDialog);
  const openDeadlineDialog = useEditorStore((s) => s.openDeadlineDialog);
  const unassignTranslator = useEditorStore((s) => s.unassignTranslator);
  const unassignReviewer = useEditorStore((s) => s.unassignReviewer);

  // What a saved source edit produced, shown until the router refresh that
  // follows the save delivers the same text as a prop. Keyed on the prop it
  // replaced, so a later prop change wins over it.
  const [savedSource, setSavedSource] = useState<{ replaced: string; content: string } | null>(null);
  const sourceContent: string =
    savedSource && savedSource.replaced === sourceVersion.content ? savedSource.content : sourceVersion.content;

  const sourceFormattedContent = useMemo(() => getContentWithoutFrontmatter(sourceContent), [sourceContent]);
  const translationFormattedContent = useMemo(() => {
    if (!content) return translationPreviewEmptyText ?? '';
    return getContentWithoutFrontmatter(content);
  }, [content, translationPreviewEmptyText]);

  const resolvedCanEditSource = evalCap(canEditSource, targetVersion);
  const resolvedCanCreateSuggestions =
    canCreateSuggestions !== undefined ? evalCap(canCreateSuggestions, targetVersion) : undefined;
  const resolvedDisableReopen = disableReopen !== undefined ? evalCap(disableReopen, targetVersion) : undefined;
  const resolvedReviewConfig = reviewConfig
    ? {
        canEdit: evalCap(reviewConfig.canEdit, targetVersion),
        editDisabled: statusChanging,
        renderEditActions: reviewConfig.renderEditActions,
        showEditButton: reviewConfig.showEditButton ? evalCap(reviewConfig.showEditButton, targetVersion) : false,
        machineTranslation: reviewConfig.machineTranslation ?? null,
      }
    : undefined;

  const isAiReview = variant === 'review' && !!resolvedReviewConfig?.machineTranslation;
  const inReview = targetVersion?.status === DocumentStatus.PENDING_REVIEW;
  const statusControl = targetVersion ? (
    <StatusDropdown
      currentStatus={targetVersion.status}
      versionId={targetVersion.id}
      user={user}
      canDeploy={canDeploy}
      canChangeStatus={canChangeStatus}
      documentId={documentId}
      disabled={isAnyLoading}
      onStatusChange={handleStatusChange}
      onReviewRequested={openReviewDialog}
      openSuggestionsCount={openSuggestionsCount}
      allowedStatuses={isAiReview ? AI_REVIEW_STATUSES : undefined}
      primaryApproval={isAiReview && inReview}
      approvalHintId={isAiReview && inReview && openSuggestionsCount > 0 ? approvalHintId : undefined}
    />
  ) : undefined;

  const handleSourceSave = async () => {
    await saveSource(sourceVersion.id);
    setSavedSource({ replaced: sourceVersion.content, content: sourceEditContent });
    router.refresh();
  };

  const handleSourceDelete = async () => {
    await deleteSource();
    router.push('/documents');
  };

  return (
    <SourceTranslationViewer
      ref={viewerRef}
      variant={variant}
      layout={layout}
      className="h-full"
      contentLanguage={contentLanguage}
      sourceContent={sourceContent}
      sourceFormattedContent={sourceFormattedContent}
      translationContent={content}
      translationFormattedContent={translationFormattedContent}
      translationPlaceholder={translationPlaceholder}
      translationPreviewEmptyText={translationPreviewEmptyText}
      audioTextVersionId={audioTextVersionId}
      requestedView={requestedTranslationView}
      onRequestedViewShown={() => requestTranslationView(null)}
      onAudioTranscriptStateChange={setAudioTranscriptState}
      onTranslationChange={setContent}
      sourceBadge={<Badge variant="outline">{sourceVersion.language.name}</Badge>}
      translationBadge={<Badge variant="outline">{targetVersion?.language?.name || 'New Translation'}</Badge>}
      translationStarted={isTranslationStarted(targetVersion?.status)}
      targetLanguageMissing={targetLanguageMissing}
      onStartTranslation={startTranslation}
      startingTranslation={isStartingTranslation}
      onOpenGuide={() => setMarkdownGuideOpen(true)}
      canEditSource={resolvedCanEditSource}
      onSourceChange={setSourceEditContent}
      onSourceSave={handleSourceSave}
      onSourceDelete={handleSourceDelete}
      sourceEditContent={sourceEditContent}
      reviewConfig={resolvedReviewConfig}
      aiReviewHeader={
        isAiReview
          ? {
              title: documentTitle,
              sourceLanguage: sourceVersion.language.name,
              action: !inReview || canChangeStatus ? statusControl : undefined,
              approvalHintId,
            }
          : undefined
      }
      translationAlternative={
        isAiReview && inReview && resolvedReviewConfig?.showEditButton && targetVersion && contentLanguage === 'markdown'
          ? { versionId: targetVersion.id, language: targetVersion.language.name }
          : undefined
      }
      suggestions={suggestions}
      canCreateSuggestions={resolvedCanCreateSuggestions}
      currentUserId={user.id}
      onSuggestionClick={() => {}}
      onApplySuggestion={readOnlyReview ? undefined : applySuggestion}
      onDismissSuggestion={readOnlyReview ? undefined : dismissSuggestion}
      onReopenSuggestion={readOnlyReview ? undefined : reopenSuggestion}
      onEditSuggestion={readOnlyReview ? undefined : editSuggestion}
      onCreateSuggestion={createSuggestion}
      documentVersion={targetVersion?.version ?? 1}
      isApplyingSuggestion={isApplyingSuggestion}
      isDismissingSuggestion={isDismissingSuggestion}
      onReply={readOnlyReview ? undefined : replySuggestion}
      onCreateGeneralThread={readOnlyReview ? undefined : createGeneralThread}
      disableReopen={resolvedDisableReopen}
      sidebarSummary={
        <>
          {sidebarActions}
          {sidebarSummary}
        </>
      }
      sidebarDetails={sidebarDetails}
      sidebarDetailsDefaultOpen={sidebarDetailsDefaultOpen}
      status={targetVersion?.status}
      panelActions={panelActions}
      onToggleZen={onToggleZen}
      sidebarHeader={
        <DocumentInfoCard
          meta={[
            `v${targetVersion?.version ?? 1}`,
            `${wordCount.toLocaleString()} ${wordCount === 1 ? 'word' : 'words'}`,
            `${openSuggestionsCount} open ${openSuggestionsCount === 1 ? 'comment' : 'comments'}`,
            targetVersion ? `updated ${shortAgo(targetVersion.updatedAt)}` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
          statusControl={isAiReview ? undefined : statusControl}
          status={targetVersion?.status}
          translator={targetVersion?.user ?? null}
          reviewer={targetVersion?.reviewer}
          language={targetVersion?.language?.name}
          deadline={targetVersion?.deadline}
          reviewDeadline={targetVersion?.reviewDeadline}
          onAssignTranslator={
            isAdminClient(user) && translationProjectId && targetVersion ? openAssignTranslatorDialog : undefined
          }
          onUnassignTranslator={isAdminClient(user) && targetVersion?.user ? unassignTranslator : undefined}
          onAssignReviewer={
            isAdminClient(user) && translationProjectId && targetVersion ? openAssignReviewerDialog : undefined
          }
          onUnassignReviewer={isAdminClient(user) && targetVersion?.reviewer ? unassignReviewer : undefined}
          onEditDeadline={isAdminClient(user) && translationProjectId && targetVersion ? openDeadlineDialog : undefined}
        />
      }
    />
  );
}

// ──────────────────────────────────────────────────────────────
// Internal: collapsible details (stepper + extras + activity log)
// ──────────────────────────────────────────────────────────────

const AI_REVIEW_STATUSES = [DocumentStatus.PENDING_REVIEW, DocumentStatus.APPROVED, DocumentStatus.DEPLOYED];

const STATUS_STEPS = DOCUMENT_STATUS_SEQUENCE.map((status, index) => ({
  status,
  step: index + 1,
  config: getDocumentStatusConfig(status),
}));

function EditorDetails({ extraDetails, activityLogs }: { extraDetails?: ReactNode; activityLogs?: any[] }) {
  const targetVersion = useEditorStore((s) => s.targetVersion);
  const [detailsExpanded, setDetailsExpanded] = useState(false);

  const logs = activityLogs ?? targetVersion?.activityLogs ?? [];

  return (
    <div className="mt-1 p-4">
      <button
        onClick={() => setDetailsExpanded(!detailsExpanded)}
        className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors py-1"
      >
        {detailsExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        {detailsExpanded ? 'Hide details' : 'Show details'}
      </button>
      {detailsExpanded && (
        <div className="space-y-4 py-2">
          <Stepper value={getStatusStep(targetVersion?.status ?? null)} orientation="horizontal">
            <StepperNav>
              {STATUS_STEPS.map(({ step, status, config }) => (
                <StepperItem key={status} step={step} completed={isStepCompleted(step, targetVersion?.status ?? null)}>
                  <StepperTrigger disabled>
                    <StepperStatusIndicator status={status} />
                    <StepperTitle className={config.color.textClass}>{config.name}</StepperTitle>
                  </StepperTrigger>
                  {step < STATUS_STEPS.length && <StepperSeparator />}
                </StepperItem>
              ))}
            </StepperNav>
          </Stepper>

          {extraDetails}

          {logs.length > 0 && <ActivityLog entries={logs} />}
        </div>
      )}
    </div>
  );
}

// Tiny helper: enable autosave from inside the provider context, and offer
// back any unsaved text a previous visit left behind.
function AutoSaveTrigger({ delayMs }: { delayMs: number }) {
  useAutoSave({ delayMs });
  useDraftRestoreOffer();
  return null;
}

// Reload suggestions whenever the version id changes (handles new versions
// being created in translate, and ensures review re-syncs across navigations)
function ReloadSuggestionsOnVersionChange() {
  const versionId = useEditorStore((s) => s.targetVersion?.id);
  const reloadSuggestions = useEditorStore((s) => s.reloadSuggestions);
  useEffect(() => {
    reloadSuggestions();
  }, [versionId, reloadSuggestions]);
  return null;
}

// The canonical URL carries no editor verb, so a status change never invalidates
// the address — it invalidates what the server renders at it. Refresh and let the
// page pick the other editor.
function RouteGuardOnStatusChange({ variant }: { variant: 'review' | 'translate' }) {
  const router = useRouter();
  const status = useEditorStore((s) => s.targetVersion?.status);

  useEffect(() => {
    if (!status) return;
    const belongsHere = isDraftPhase(status) ? variant === 'translate' : variant === 'review';
    if (!belongsHere) {
      router.refresh();
    }
  }, [router, variant, status]);

  return null;
}

/**
 * Tells the Scripture panel whether the translation can be edited, from the
 * live version: a review approved while the page is open stops it offering
 * changes it could not make.
 */
function ReportScriptureEditable({ canEdit }: { canEdit?: CapFn }) {
  const report = useScriptureHost()?.reportEditable;
  const targetVersion = useEditorStore((s) => s.targetVersion);
  const editable = canEdit === undefined ? true : Boolean(evalCap(canEdit, targetVersion));
  useEffect(() => report?.(editable), [report, editable]);
  return null;
}

// ──────────────────────────────────────────────────────────────
// Public component
// ──────────────────────────────────────────────────────────────

interface DocumentEditorProps {
  // Provider data
  document: any;
  sourceVersion: any;
  targetVersion: any | null;
  initialSuggestions?: any[];
  translationProjectId: string | null;
  /** The language this page translates into; used to create the first version. */
  targetLanguageId: string;

  // User
  user: SessionUser;
  /** Resolved on the server against this version's language. */
  canDeploy: boolean;
  /** On this language's team, or an administrator: may move the version's status. */
  canChangeStatus: boolean;
  readOnlyReview?: boolean;

  // Header — page-supplied, and now only for chrome a view adds to itself:
  // zen mode's own bar. The default layout has none.
  header?: ReactNode;

  // Outer container
  fullscreen?: boolean;
  outerClassName?: string;

  // Viewer
  variant: 'review' | 'translate';
  layout?: 'default' | 'zen';
  viewerRef?: Ref<SourceTranslationViewerHandle>;
  translationPlaceholder?: string;
  translationPreviewEmptyText?: string;
  /** Version id when this document is eligible for audio; enables the Audio text tab. */
  audioTextVersionId?: string | null;
  /** The language this editor is open on, for the shell's trail. */
  targetLanguageName?: string | null;
  /** The editor's own controls, drawn in the document panel's header row. */
  panelActions?: ReactNode;
  /** Toggles zen mode; the panel's folded rail keeps a button for it. */
  onToggleZen?: () => void;

  // Capabilities (value or function of live targetVersion from store)
  canEditSource: CapFn;
  canCreateSuggestions?: CapFn;
  disableReopen?: CapFn;
  reviewConfig?: ReviewConfig;

  // Suggestion handler (review-only edit)
  onEditSuggestion?: (id: string, data: { comment: string; proposedText?: string }) => Promise<void>;

  // Sidebar summary + details (audio, deploy, workflow actions)
  sidebarActions?: ReactNode;
  sidebarSummary?: ReactNode;
  sidebarDetails?: ReactNode;
  sidebarDetailsDefaultOpen?: boolean;

  // Details panel
  extraDetails?: ReactNode;
  activityLogs?: any[];
  hideDetails?: boolean;

  // Translate-only autosave
  autoSaveDelayMs?: number;
}

export function DocumentEditor({
  document,
  sourceVersion,
  targetVersion,
  initialSuggestions = [],
  translationProjectId,
  targetLanguageId,
  user,
  canDeploy,
  canChangeStatus,
  readOnlyReview,
  header,
  fullscreen,
  outerClassName,
  variant,
  layout = 'default',
  viewerRef,
  translationPlaceholder,
  translationPreviewEmptyText,
  audioTextVersionId,
  canEditSource,
  canCreateSuggestions,
  disableReopen,
  reviewConfig,
  onEditSuggestion,
  sidebarActions,
  sidebarSummary,
  sidebarDetails,
  sidebarDetailsDefaultOpen,
  targetLanguageName,
  panelActions,
  onToggleZen,
  extraDetails,
  activityLogs,
  hideDetails,
  autoSaveDelayMs,
}: DocumentEditorProps) {
  // The editor wants to be exactly one viewport tall: header row, then panes
  // filling what is left. Subtracting the shell's own topbar (--header-height)
  // from the viewport is the whole calculation, and it keeps the panes from
  // leaving a dead strip at the bottom the way the hardcoded rem value did.
  const outer =
    outerClassName ??
    (fullscreen
      ? 'fixed inset-0 z-50 flex flex-col bg-workspace'
      : 'flex h-[calc(100svh-var(--header-height,3rem))] min-h-0 flex-col bg-workspace');
  const viewerWrapper = 'flex min-h-0 flex-1 flex-col';
  const contentLanguage = getEditorLanguage(document.originalFilename ?? '');
  // The Audio text tab lives in the tab strip a YAML document does not get, so
  // on one it would be a pane with no way back out. Deciding it once here keeps
  // the tab, the sidebar card's link to it, and the panel itself answering the
  // same question.
  const audioTextTarget = contentLanguage === 'yaml' ? null : (audioTextVersionId ?? null);

  // The shell's breadcrumb shows what this page is, by name: the pathname only
  // knows the slug and the language code, so the editor publishes the rest
  // while it is mounted.
  const publishTrail = useTrailStore((s) => s.publish);
  const languageName = targetLanguageName ?? sourceVersion.language.name;
  useEffect(
    () =>
      publishTrail([
        { label: 'Documents', href: '/documents' },
        ...(document.sourceProject
          ? [
              {
                label: document.sourceProject.name,
                href: buildProjectPath(document.sourceProject.slug),
              },
            ]
          : []),
        { label: document.title },
        ...(languageName ? [{ label: languageName }] : []),
      ]),
    [publishTrail, document.title, document.sourceProject, languageName],
  );

  return (
    <EditorProvider
      documentId={document.id}
      documentTitle={document.title}
      sourceLanguageName={sourceVersion.language.name}
      originalFilename={document.originalFilename ?? null}
      targetLanguageId={targetLanguageId}
      targetVersion={targetVersion}
      sourceContent={sourceVersion.content}
      initialSuggestions={initialSuggestions}
      translationProjectId={translationProjectId}
      audioTextVersionId={audioTextTarget}
    >
      {autoSaveDelayMs ? <AutoSaveTrigger delayMs={autoSaveDelayMs} /> : null}
      <ReloadSuggestionsOnVersionChange />
      <RouteGuardOnStatusChange variant={variant} />
      <ReportScriptureEditable canEdit={reviewConfig?.canEdit} />

      <div className={outer}>
        {header}

        <div className={viewerWrapper}>
          <div className="min-h-0 flex-1">
            <EditorViewer
              variant={variant}
              layout={layout}
              viewerRef={viewerRef}
              sourceVersion={sourceVersion}
              documentTitle={document.title}
              user={user}
              canDeploy={canDeploy}
              canChangeStatus={canChangeStatus}
              readOnlyReview={readOnlyReview}
              canEditSource={canEditSource}
              canCreateSuggestions={canCreateSuggestions}
              disableReopen={disableReopen}
              reviewConfig={reviewConfig}
              translationPlaceholder={translationPlaceholder}
              translationPreviewEmptyText={translationPreviewEmptyText}
              audioTextVersionId={audioTextTarget}
              onEditSuggestion={onEditSuggestion}
              sidebarActions={sidebarActions}
              sidebarSummary={sidebarSummary}
              sidebarDetails={sidebarDetails}
              sidebarDetailsDefaultOpen={sidebarDetailsDefaultOpen}
              contentLanguage={contentLanguage}
              panelActions={panelActions}
              onToggleZen={onToggleZen}
              targetLanguageMissing={!targetLanguageId}
            />
          </div>

          {!hideDetails && <EditorDetails extraDetails={extraDetails} activityLogs={activityLogs} />}
        </div>

        <EditorDialogs />
      </div>
    </EditorProvider>
  );
}
