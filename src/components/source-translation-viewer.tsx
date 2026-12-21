import { diff } from '@codemirror/merge';
import { parseFrontmatter } from '@/lib/frontmatter';
import { AiReviewHeader, type AiReviewHeaderData } from '@/components/editor/ai-review-header';
import {
  ChooseTranslationReplacement,
  getSourceExcerpt,
  SourceAlternativeButton,
  TranslationAlternative,
} from '@/components/editor/review-translation-alternative';
import { toast } from 'sonner';
import { RawEditorPane } from '@/components/raw-editor-panel';
import { DocumentPanel } from '@/components/editor/document-panel';
import { PaneTabs } from '@/components/editor/pane-tabs';
import type { CodeEditorHandle } from '@/components/editor/code-editor';
import { useCursorSync } from '@/components/editor/use-cursor-sync';
import { useSourceEditing } from '@/components/editor/use-source-editing';
import { useFollowSelection } from '@/components/editor/toolbar-placement';
import { DiscardDialog } from '@/components/editor/discard-dialog';
import { useSuggestionAuthoring } from '@/components/editor/use-suggestion-authoring';
import { SuggestionFormSurface } from '@/components/editor/suggestion-form-surface';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { SidebarProvider, useSidebar } from '@/components/ui/sidebar';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';
import { getDocumentStatusConfig } from '@/constants/document-status';
import { EDITOR_SIDEBAR_COOKIE_NAME } from '@/lib/sidebar-cookie';
import { DocumentStatus, SuggestionStatus } from '@/generated/prisma/enums';
import {
  Edit,
  Eye,
  FileCode,
  FileEdit,
  Loader2,
  MessageSquare,
  PanelRightOpen,
  Plus,
  Save,
  Sparkles,
  X,
} from 'lucide-react';
import { DiffEditor } from '@/components/editor/diff-editor';
import { type ComponentType, ReactNode, forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ReaderPreview } from '@/components/reader-preview';
import { SuggestionWithUser } from '@/domain/suggestion/suggestion.types';
import type { LintDiagnostic } from '@/lib/lint';
import { LintStatusBar } from '@/components/editor/lint-status-bar';
import { MarkdownGuideDialog } from '@/components/markdown-guide';
import { SuggestionDiffViewer } from './suggestion-diff-viewer';
import { SuggestionForm } from './suggestion-form';
import { CopyAllButton } from './editor/copy-all-button';
import { FormattingToolbar } from './editor/formatting-toolbar';
import { useFormattingToolbar } from './editor/use-formatting-toolbar';
import { SuggestionInlineToolbar } from './suggestion-inline-toolbar';
import { AudioTextPanel } from '@/components/audio-text-panel';
import type { AudioTranscriptState } from '@/domain/audio/audio.types';
// SuggestionType enum values
const SuggestionType = {
  COMMENT: 'COMMENT' as const,
  CHANGE: 'CHANGE' as const,
};
type SuggestionType = 'COMMENT' | 'CHANGE';

type ViewerVariant = 'translate' | 'review';
type ReviewFormat = 'formatted' | 'raw';
type ReviewReference = 'source' | 'ai-draft';
type MobilePane = ReviewReference | 'translation';

const REVIEW_FORMAT_TABS = [
  { value: 'formatted', label: 'Preview' },
  { value: 'raw', label: 'Markdown' },
] satisfies { value: ReviewFormat; label: string }[];

export interface SourceTranslationViewerHandle {
  enterTranslationEditMode: () => void;
  exitTranslationEditMode: () => void;
}

/** Formatted and Review are the old pair; Audio text is offered only where audio applies. */
type TranslationViewMode = 'formatted' | 'review' | 'audio' | 'ai-diff';

interface SourceTranslationViewerProps {
  variant: ViewerVariant;
  className?: string;
  layout?: 'default' | 'zen';
  aiReviewHeader?: AiReviewHeaderData;
  translationAlternative?: { versionId: string; language: string };
  sourceContent: string;
  sourceFormattedContent: string;
  translationContent: string;
  translationFormattedContent?: string;
  translationPlaceholder?: string;
  translationPreviewEmptyText?: string;
  /**
   * Offers the Audio text tab. Resolved on the server from the same eligibility
   * check that decides whether audio is generated at all, so the tab never
   * appears on a document that will never have any.
   */
  audioTextVersionId?: string | null;
  /** Set by something outside the viewer (the audio card) asking for a tab. */
  requestedView?: 'audio' | null;
  onRequestedViewShown?: () => void;
  onTranslationChange?: (value: string) => void;
  sourceBadge?: ReactNode;
  translationBadge?: ReactNode;
  sourceHeaderExtra?: ReactNode;
  translationHeaderExtra?: ReactNode;
  // Source editing props
  canEditSource?: boolean;
  onSourceChange?: (value: string) => void;
  onSourceSave?: () => void | Promise<void>;
  onSourceDelete?: () => void | Promise<void>;
  sourceEditContent?: string;
  reviewConfig?: {
    canEdit?: boolean;
    editButtonLabel?: string;
    EditActions?: ComponentType<{ exitEditMode: () => void }>;
    editingDefault?: boolean;
    editDisabled?: boolean;
    headerExtra?: ReactNode;
    /** An Edit button on the pane, for projects whose reviewers edit AI drafts in place. */
    showEditButton?: boolean;
    /** The model's draft this text started from: an "AI-translated" marker and a diff tab. */
    machineTranslation?: { content: string; model: string | null } | null;
  };
  // Suggestion props
  suggestions?: SuggestionWithUser[];
  canCreateSuggestions?: boolean;
  currentUserId?: string;
  onSuggestionClick?: (suggestion: SuggestionWithUser) => void;
  onApplySuggestion?: (suggestionId: string) => void;
  onDismissSuggestion?: (suggestionId: string, reason?: string) => void;
  onReopenSuggestion?: (suggestionId: string) => void;
  onEditSuggestion?: (suggestionId: string, data: { comment: string; proposedText?: string }) => Promise<void> | void;
  onCreateSuggestion?: (data: {
    comment: string;
    proposedText?: string;
    type: SuggestionType;
    range: { startLine: number; startColumn: number; endLine: number; endColumn: number };
    version: number;
  }) => void;
  documentVersion?: number;
  isApplyingSuggestion?: boolean;
  isDismissingSuggestion?: boolean;
  editorRef?: React.RefObject<CodeEditorHandle | null>; // Ref to the editor, to read cursor position
  onReply?: (suggestionId: string, content: string) => void;
  onCreateGeneralThread?: (comment: string) => void;
  disableReopen?: boolean;
  sidebarHeader?: ReactNode;
  /** Workflow buttons, shown under the info card in the panel. */
  sidebarActions?: ReactNode;
  /** Compact one-line rows shown under the header (audio, deploy). */
  sidebarSummary?: ReactNode;
  /** Full panels shown in place of the feedback list when the user opens details. */
  sidebarDetails?: ReactNode;
  /** Start with the details panels open instead of the feedback list. */
  sidebarDetailsDefaultOpen?: boolean;
  /**
   * The state the version is in. The panel's collapsed rail shows it as one
   * coloured dot, so a folded panel still says where the document stands.
   */
  status?: DocumentStatus | null;
  /**
   * The editor's own controls -- the save state, the zen toggle -- drawn in the
   * panel's header row. They are chrome about the document, which is what the
   * panel is; the row above the panes had them only because it came first.
   */
  panelActions?: ReactNode;
  /**
   * Toggles zen mode. Present only on the editor that has one; the folded rail
   * then keeps its button, because zen is a change of view and the rail is
   * still on screen.
   */
  onToggleZen?: () => void;
  /** Language id for the code panes. When 'yaml', the Markdown-rendered views are hidden. */
  contentLanguage?: 'markdown' | 'yaml';
  /**
   * False until this language has a version. The translation pane then offers
   * the call to action instead of an editor — there is nothing to type into yet,
   * and linting an empty document only reports everything as missing.
   */
  translationStarted?: boolean;
  onStartTranslation?: () => void;
  startingTranslation?: boolean;
  /**
   * True when this document has no target language yet, so there is nothing to
   * translate into. The panel says so in full; the folded rail has to say it
   * too, since the panel's folded state persists across documents and would
   * otherwise leave the next one silently empty.
   */
  targetLanguageMissing?: boolean;
  /** Opens the Markdown guide from a lint finding. */
  onOpenGuide?: () => void;
  /** Passed through to the Audio text tab so the sidebar card's badge follows what happens in it. */
  onAudioTranscriptStateChange?: (state: AudioTranscriptState) => void;
}

/**
 * Where the cursor sits in this pane and where its counterpart sits in the
 * other, kept in step by the cursor handlers above. It lives in the pane header
 * because it is chrome: as a strip above the editor it bought its own line of
 * the document it only describes.
 */
function CursorSync({ line, otherLine, title }: { line: number; otherLine: number; title: string }) {
  return (
    <span
      className="hidden shrink-0 items-center gap-1 font-mono text-[11px] tabular-nums text-muted-foreground sm:inline-flex"
      title={title}
    >
      L{line}
      <span className="text-muted-foreground/50" aria-hidden>
        ↔
      </span>
      <span className="text-muted-foreground/60">L{otherLine}</span>
    </span>
  );
}

export const SourceTranslationViewer = forwardRef<SourceTranslationViewerHandle, SourceTranslationViewerProps>(
  function SourceTranslationViewerOuter(props, ref) {
    const hasSidebar = (props.suggestions?.length ?? 0) > 0 || props.canCreateSuggestions;
    // Same condition the inner component renders the panel on -- keep the two
    // in step, or a document with only a summary renders a panel that starts
    // closed.
    const hasPanel = hasSidebar || !!props.sidebarHeader || !!props.sidebarSummary;
    return (
      <SidebarProvider
        defaultOpen={hasPanel && !props.aiReviewHeader}
        // Nested inside the app shell's own provider: keep this one from
        // stealing ⌘B (which would toggle both sidebars at once) and from
        // overwriting the shell's persisted state cookie.
        keyboardShortcut={false}
        cookieName={EDITOR_SIDEBAR_COOKIE_NAME}
        className={cn(props.className, props.layout === 'zen' && 'h-full')}
      >
        <SourceTranslationViewerInner ref={ref} {...props} />
      </SidebarProvider>
    );
  },
);

const SourceTranslationViewerInner = forwardRef<SourceTranslationViewerHandle, SourceTranslationViewerProps>(
  function SourceTranslationViewerInner(
    {
      variant,
      layout = 'default',
      aiReviewHeader,
      translationAlternative,
      sourceContent,
      sourceFormattedContent,
      translationContent,
      translationFormattedContent,
      translationPlaceholder = 'Enter your translation here...',
      translationPreviewEmptyText = '*No content yet...*',
      audioTextVersionId = null,
      requestedView = null,
      onRequestedViewShown,
      onTranslationChange,
      sourceBadge,
      translationBadge,
      sourceHeaderExtra,
      translationHeaderExtra,
      canEditSource = false,
      onSourceChange,
      onSourceSave,
      sourceEditContent,
      reviewConfig,
      suggestions = [],
      canCreateSuggestions = false,
      currentUserId,
      onSuggestionClick,
      onApplySuggestion,
      onDismissSuggestion,
      onReopenSuggestion,
      onEditSuggestion,
      onCreateSuggestion,
      documentVersion = 1,
      editorRef: externalEditorRef,
      onReply,
      onCreateGeneralThread,
      disableReopen = false,
      sidebarHeader,
      sidebarActions,
      sidebarSummary,
      sidebarDetails,
      sidebarDetailsDefaultOpen = false,
      status,
      panelActions,
      onToggleZen,
      contentLanguage = 'markdown',
      translationStarted = true,
      targetLanguageMissing = false,
      onStartTranslation,
      startingTranslation = false,
      onOpenGuide,
      onAudioTranscriptStateChange,
    },
    ref,
  ) {
    const [sidebarView, setSidebarView] = useState<'threads' | 'details'>(
      sidebarDetailsDefaultOpen ? 'details' : 'threads',
    );
    const isZen = layout === 'zen';
    const isYaml = contentLanguage === 'yaml';
    const machineTranslation = variant === 'review' ? (reviewConfig?.machineTranslation ?? null) : null;
    const { open: sidebarOpen, setOpen: setSidebarOpen, openMobile, setOpenMobile, toggleSidebar } = useSidebar();
    const isMobile = useIsMobile();
    // Mobile shows one pane at a time; translation is the working pane, so start there.
    const [mobilePane, setMobilePane] = useState<MobilePane>('translation');
    const [reference, setReference] = useState<ReviewReference>('source');
    const [aiComparisonFormat, setAiComparisonFormat] = useState<ReviewFormat>('raw');
    const [aiTranslationFormat, setAiTranslationFormat] = useState<ReviewFormat>('formatted');
    const [mounted, setMounted] = useState(false);
    const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
    const [sourceViewMode, setSourceViewMode] = useState<'formatted' | 'raw'>(
      aiReviewHeader && !isYaml ? 'formatted' : 'raw',
    );
    const [translateTab, setTranslateTab] = useState<'edit' | 'preview'>('edit');
    const [reviewViewMode, setReviewViewMode] = useState<TranslationViewMode>('review');

    // A YAML document's tab strip has no Audio text tab, so an Audio text pane
    // there would be one with no way back out. Everything that opens the tab
    // and everything that renders it reads this, not the prop.
    const audioTabVersionId = isYaml ? null : audioTextVersionId;

    // A request is consumed, not mirrored: the tab strip stays the one place
    // that knows which tab is open.
    useEffect(() => {
      if (requestedView === 'audio' && audioTabVersionId) {
        setReviewViewMode('audio');
        if (aiReviewHeader) setMobilePane('translation');
        onRequestedViewShown?.();
      }
    }, [requestedView, audioTabVersionId, aiReviewHeader, onRequestedViewShown]);
    const [isReviewEditing, setIsReviewEditing] = useState(reviewConfig?.editingDefault ?? false);
    const comparingAiDraft = !!aiReviewHeader && reference === 'ai-draft';
    const comparisonFormat = comparingAiDraft ? aiComparisonFormat : aiTranslationFormat;
    const showingAiPreview = !!aiReviewHeader && !isYaml && !isReviewEditing && comparisonFormat === 'formatted';
    const aiContent = machineTranslation?.content;
    const comparableContent = comparingAiDraft && (isYaml || isReviewEditing || aiComparisonFormat === 'raw')
      ? aiContent
      : undefined;
    const comparison = useMemo(() => {
      if (comparableContent === undefined) return;
      // CodeMirror normalizes line endings before applying positions.
      const original = comparableContent.replace(/\r\n?/g, '\n');
      const current = translationContent.replace(/\r\n?/g, '\n');
      const changes = diff(original, current, { scanLimit: 500 });
      return {
        original: { side: 'original' as const, ranges: changes.map(({ fromA, toA }) => ({ from: fromA, to: toA })) },
        current: { side: 'current' as const, ranges: changes.map(({ fromB, toB }) => ({ from: fromB, to: toB })) },
      };
    }, [comparableContent, translationContent]);
    const aiFormatted = useMemo(() => aiContent ? parseFrontmatter(aiContent).content : '', [aiContent]);
    const translationEditorRef = useRef<CodeEditorHandle | null>(null);
    const aiPreviewRef = useRef<HTMLDivElement>(null);
    const sourcePreviewRef = useRef<HTMLDivElement>(null);
    const [alternativeExcerpt, setAlternativeExcerpt] = useState<string | null>(null);
    const [replacement, setReplacement] = useState<string | null>(null);
    const [replacementSelection, setReplacementSelection] = useState('');
    const editTranslationButtonRef = useRef<HTMLButtonElement>(null);
    const [translationDiagnostics, setTranslationDiagnostics] = useState<LintDiagnostic[]>([]);
    const sourceEditorRef = useRef<CodeEditorHandle | null>(null);
    const sourceContainerRef = useRef<HTMLDivElement>(null);
    const translationContainerRef = useRef<HTMLDivElement>(null);
    const [selectedUserId] = useState<string | null>(null); // Filter by user for diff view

    useEffect(() => {
      setMounted(true);
    }, []);

    // Count open suggestions
    const openSuggestionsCount = useMemo(() => {
      return suggestions.filter((s) => s.status === SuggestionStatus.OPEN).length;
    }, [suggestions]);

    const translationPreview = translationFormattedContent ?? translationContent;
    const translationRawVisible =
      variant === 'translate'
        ? translateTab === 'edit'
        : aiReviewHeader
          ? !showingAiPreview && (isReviewEditing || reviewViewMode !== 'audio')
          : isReviewEditing || reviewViewMode === 'review';
    const isReviewMode = variant === 'review' && translationRawVisible && !isReviewEditing;
    // The cursor chip only means something when both panes are showing editors:
    // it names this pane's line and the line the other pane is parked on. It is
    // also when a line moved to in one comes level in the other -- side by
    // side, not a tab apart.
    const showCursorSync = !comparingAiDraft && sourceViewMode === 'raw' && translationRawVisible;
    const {
      sourceLine,
      translationLine,
      syncedSourceLine,
      syncedTranslationLine,
      handleSourceCursorChange,
      handleTranslationCursorChange,
      jumpToTranslationLine,
      clearTranslationSync,
    } = useCursorSync({
      sourceContent,
      translationContent,
      sourceEditorRef,
      translationEditorRef,
      active: showCursorSync && !isMobile,
      translationRawVisible,
      sourceRawVisible: sourceViewMode === 'raw',
    });
    const {
      isSourceEditing,
      sourceEditValue,
      sourceSaving,
      sourcePaneDiagnostics,
      setSourceDiagnostics,
      handleSourceEditChange,
      handleSourceSave,
      handleSourceCancel,
      enterSourceEditMode,
    } = useSourceEditing({
      canEditSource,
      sourceContent,
      sourceEditContent,
      onSourceChange,
      onSourceSave,
      // `!isYaml` for the same reason the editor gates itself on the language:
      // these are Markdown rules.
      inPreview: !isYaml && sourceViewMode === 'formatted',
      onEnter: () => setSourceViewMode('raw'),
    });

    // Show suggestions decorations and selection toolbar in review mode OR when suggestions exist in translate mode
    const showSuggestionDecorations = suggestions.length > 0;
    const showSelectionToolbar = canCreateSuggestions && (isReviewMode || showSuggestionDecorations);
    // Formatting is offered wherever the translation pane is the thing being
    // typed into. Where the suggestion toolbar owns the selection (review, or a
    // document with feedback), that toolbar keeps the spot.
    const formattingEnabled = variant === 'translate' && translateTab === 'edit' && !showSelectionToolbar;

    const authoring = useSuggestionAuthoring({
      translationContent,
      editorRef: translationEditorRef,
      externalEditorRef,
      showSelectionToolbar,
      formattingEnabled,
      documentVersion,
      onCreateSuggestion,
      viewKey: `${reviewViewMode}:${translateTab}:${isReviewEditing}:${showingAiPreview}`,
    });
    const {
      showSuggestionForm,
      suggestionFormType,
      selectedRange,
      selectedText,
      toolbarPosition,
      setToolbarPosition,
      suggestionFormDirtyRef,
      audioDraftDirtyRef,
      requestLeaveAudioText,
      requestCloseSuggestionForm,
      handleSelectionChange,
      openSuggestionForm: handleCreateSuggestion,
      submitSuggestionForm: handleSuggestionFormSubmit,
    } = authoring;

    // The suggestion toolbar is placed where the selection is on screen, so it
    // moves with the selection as the pane scrolls.
    useFollowSelection(toolbarPosition !== null, translationContainerRef, translationEditorRef, setToolbarPosition);

    // Threads are anchored to editor lines, so a thread tapped while the pane
    // shows Live or Audio text first switches the pane to its editor. Leaving
    // Audio text asks before it drops an unsaved draft.
    const showTranslationEditor = (proceed: () => void) => {
      if (isYaml || translationRawVisible) {
        proceed();
        return;
      }
      if (variant === 'translate') {
        setTranslateTab('edit');
        proceed();
        return;
      }
      const openReviewText = () => {
        setReviewViewMode('review');
        if (aiReviewHeader) {
          if (comparingAiDraft) setAiComparisonFormat('raw');
          else setAiTranslationFormat('raw');
        }
        proceed();
      };
      if (reviewViewMode === 'audio') requestLeaveAudioText(openReviewText);
      else openReviewText();
    };

    const handleSuggestionClickInternal = (suggestion: SuggestionWithUser) => {
      setActiveThreadId(suggestion.id);
      const needsLayout = isMobile || !(isYaml || translationRawVisible);
      if (isMobile) {
        // The thread list lives in the mobile Sheet; jump back to the
        // translation pane so the selected suggestion is actually visible.
        setOpenMobile(false);
        setMobilePane('translation');
      }
      showTranslationEditor(() => {
        // A pane or editor that was hidden until this render has no height to
        // scroll in yet; reveal the lines once it is laid out.
        if (needsLayout) {
          setTimeout(() => revealSuggestion(suggestion), 50);
        } else {
          revealSuggestion(suggestion);
        }
        onSuggestionClick?.(suggestion);
      });
    };

    const revealSuggestion = (suggestion: SuggestionWithUser) => {
      try {
        // Only scroll editor for anchored suggestions
        if (
          suggestion.startLine != null &&
          suggestion.startColumn != null &&
          suggestion.endLine != null &&
          suggestion.endColumn != null
        ) {
          const editor = (translationEditorRef.current || externalEditorRef?.current)?.editor;
          if (editor) {
            const range = {
              startLine: suggestion.startLine,
              startColumn: suggestion.startColumn,
              endLine: suggestion.endLine,
              endColumn: suggestion.endColumn,
            };
            editor.revealRange(range);
            editor.setSelection(range);
          }

          // Both panes mark the lines for context; the source shows its
          // editor if it was on the preview, so the mark is visible.
          jumpToTranslationLine(suggestion.startLine);
          if (!comparingAiDraft && sourceViewMode !== 'raw') {
            setSourceViewMode('raw');
          }
        }
      } catch (error) {
        console.error('Error selecting suggestion in editor:', error);
      }
    };

    // One pane object, shared by both sides: a sheet on the workspace ground,
    // with room for a header and nothing else of its own.
    const paneClassName = cn(
      'min-h-0 min-w-0 flex-1 gap-0 overflow-hidden rounded-lg border bg-editor p-0 shadow-none',
      aiReviewHeader && 'rounded-xl',
    );
    const panelStatus = status && !aiReviewHeader ? getDocumentStatusConfig(status) : null;
    const bodyClassName = 'relative min-h-0 flex-1 overflow-hidden';
    // One 44px row while everything fits. A narrow pane (a side panel open, a
    // small window, a long tab list) wraps the actions onto a second row
    // instead of clipping them at the pane's edge.
    const paneHeaderClassName =
      aiReviewHeader
        ? 'flex min-h-11 shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b px-3 py-1'
        : 'flex min-h-11 shrink-0 flex-wrap items-center justify-between gap-x-1 gap-y-1 border-b px-2 py-1 md:gap-x-2 md:px-3';
    const paneActionsClassName = 'ms-auto flex min-w-0 flex-wrap items-center justify-end gap-1 md:gap-2';
    // Mobile: only the active pane is displayed; desktop keeps both side by side.
    const paneVisibility = (visible: boolean) => (visible ? 'flex' : 'hidden md:flex');
    const sourcePaneVisible = !isMobile || mobilePane === 'source';
    const translationPaneVisible = !isMobile || mobilePane === 'translation';
    // Report only once there is text to report on. A version that has just
    // been started is empty, and checking it against the source calls every
    // heading, key and link missing — an error the translator has not made.
    const translationHasContent = translationContent.trim().length > 0;
    // Not started covers two cases: a version that has never been written to,
    // and one sent back to Not Started with text still on it. The second must
    // not be told there is no translation -- and it is worth saying why the
    // editor is closed, since autosave is off until the version is claimed.
    const startCopy = translationHasContent
      ? {
          title: 'Translation not started',
          description:
            'This translation is back to Not Started, so nothing typed here would be saved. ' +
            'Start it to pick up the text it already has.',
        }
      : {
          title: 'No translation yet',
          description: 'Start the translation for this document and write it here, next to the source.',
        };

    const preserveTranslationPosition = (from: ReviewFormat, to: ReviewFormat, focusEditor = false) => {
      const scroller = (format: ReviewFormat) =>
        format === 'formatted' ? aiPreviewRef.current : translationEditorRef.current?.view?.scrollDOM;
      const previous = scroller(from);
      const range = previous ? previous.scrollHeight - previous.clientHeight : 0;
      const progress = from !== to && previous && previous.clientHeight > 0 && range > 0
        ? previous.scrollTop / range
        : undefined;
      if (progress === undefined && !focusEditor) return;
      requestAnimationFrame(() => {
        if (focusEditor) translationEditorRef.current?.view?.focus();
        const next = scroller(to);
        if (next && progress !== undefined) next.scrollTop = progress * (next.scrollHeight - next.clientHeight);
      });
    };

    const changeReference = (next: ReviewReference) => {
      const nextFormat = next === 'source' ? aiTranslationFormat : aiComparisonFormat;
      const apply = () => {
        if (!isYaml && !isReviewEditing && reviewViewMode !== 'audio') {
          preserveTranslationPosition(comparisonFormat, nextFormat);
        }
        setReference(next);
      };
      if (reviewViewMode === 'audio') {
        requestLeaveAudioText(() => {
          setReviewViewMode('review');
          apply();
        });
      } else if (nextFormat === 'formatted' && comparisonFormat !== nextFormat) {
        requestCloseSuggestionForm(apply);
      } else {
        apply();
      }
    };

    const changeReviewFormat = (next: ReviewFormat) => {
      const apply = () => {
        preserveTranslationPosition(comparisonFormat, next);
        if (comparingAiDraft) setAiComparisonFormat(next);
        else setAiTranslationFormat(next);
      };
      if (next === 'formatted') requestCloseSuggestionForm(apply);
      else apply();
    };

    const exitReviewEditMode = () => {
      setIsReviewEditing(false);
      setReplacement(null);
      if (aiReviewHeader) {
        if (!isYaml) preserveTranslationPosition('raw', comparisonFormat);
        requestAnimationFrame(() => editTranslationButtonRef.current?.focus({ preventScroll: true }));
      } else {
        setReviewViewMode('review');
        clearTranslationSync();
      }
    };

    const enterReviewEditMode = (afterEnter?: () => void) => {
      if (!reviewConfig?.canEdit || (aiReviewHeader && reviewConfig.editDisabled)) return;
      const enter = () => {
        if (aiReviewHeader) {
          preserveTranslationPosition(showingAiPreview ? 'formatted' : 'raw', 'raw', true);
          if (reviewViewMode === 'audio') setReviewViewMode('review');
          setMobilePane('translation');
        }
        setIsReviewEditing(true);
        setTranslateTab('edit');
        afterEnter?.();
      };
      if (reviewViewMode === 'audio') requestLeaveAudioText(enter);
      else if (aiReviewHeader) requestCloseSuggestionForm(enter);
      else enter();
    };

    const canSuggestAlternative = !!translationAlternative && !reviewConfig?.editDisabled && !isSourceEditing;

    const chooseReplacement = (text: string) => {
      enterReviewEditMode(() => {
        setReplacement(text);
        setReplacementSelection('');
        const view = translationEditorRef.current?.view;
        if (view) view.dispatch({ selection: { anchor: view.state.selection.main.head } });
      });
    };

    const backToAlternative = () => {
      setReplacement(null);
      setReference('source');
      setMobilePane('source');
    };

    const replaceTranslationSelection = () => {
      if (!canSuggestAlternative || !isReviewEditing || !replacement || !replacementSelection) return;
      const view = translationEditorRef.current?.view;
      if (!view || view.state.readOnly) return;
      const { from, to } = view.state.selection.main;
      if (view.state.sliceDoc(from, to) !== replacementSelection) return;
      view.dispatch({
        changes: { from, to, insert: replacement },
        selection: { anchor: from, head: from + replacement.length },
        userEvent: 'input',
      });
      setReplacement(null);
      setAlternativeExcerpt(null);
      view.focus();
      toast.success('Alternative inserted. Save your changes when ready.');
    };

    const EditActions = reviewConfig?.EditActions;
    const translationEditActions = variant === 'review' && isReviewEditing && EditActions
      ? <EditActions exitEditMode={exitReviewEditMode} />
      : null;

    useImperativeHandle(
      ref,
      () => ({
        enterTranslationEditMode: () => {
          if (variant === 'translate') {
            setTranslateTab('edit');
          } else {
            enterReviewEditMode();
          }
        },
        exitTranslationEditMode: () => {
          if (variant === 'translate') {
            setTranslateTab('preview');
          } else {
            exitReviewEditMode();
          }
        },
      }),
      [variant, enterReviewEditMode, exitReviewEditMode],
    );

    const hasSidebar = !!aiReviewHeader || suggestions.length > 0 || canCreateSuggestions;

    // A notification about a suggestion links here with ?thread=<id>. Once that
    // thread has loaded, open the panel on it and bring its lines into view,
    // the same as clicking it. Only once: after that the panel is the user's.
    const threadLinkHandled = useRef(false);
    useEffect(() => {
      if (!mounted || threadLinkHandled.current) return;
      const threadId = new URLSearchParams(window.location.search).get('thread');
      if (!threadId) {
        threadLinkHandled.current = true;
        return;
      }
      const suggestion = suggestions.find((s) => s.id === threadId);
      if (!suggestion) return;
      threadLinkHandled.current = true;
      setSidebarView('threads');
      if (isMobile) {
        // On a phone the thread list is a sheet; show the thread there.
        setActiveThreadId(suggestion.id);
        setOpenMobile(true);
        return;
      }
      if (!sidebarOpen) toggleSidebar();
      // The editor mounts after the page; give it a moment before scrolling it.
      setTimeout(() => handleSuggestionClickInternal(suggestion), 300);
      // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, when the linked thread first appears
    }, [mounted, suggestions]);
    // On mobile the panel is the offcanvas Sheet (openMobile); on desktop it's
    // the docked sidebar (open). "Show panel" must appear whenever it's closed,
    // otherwise mobile users with a pre-opened desktop state can't reach it.
    const panelHidden = isMobile ? !openMobile : !sidebarOpen;
    // The panel exists whenever it has anything to show; Document info alone is
    // enough. `hasSidebar` is narrower -- it gates the thread list -- so using
    // it for the reopen button made the panel a trapdoor on documents without
    // suggestions, and hid it outright on mobile, where it starts closed.
    const hasPanel = hasSidebar || !!sidebarHeader || !!sidebarSummary;
    // There is a translation to copy once one has been started, and the Audio
    // text tab shows a different text -- the transcript, with its own editor
    // -- so a button there reading "copy translation" would not copy what is
    // on screen.
    const showingAudioText =
      variant === 'review' && !isReviewEditing && !!audioTabVersionId && reviewViewMode === 'audio';
    const showTranslationCopy = (variant === 'review' || translationStarted) && !showingAudioText;
    const copyFormat = aiReviewHeader ? (isYaml ? 'YAML' : 'Markdown') : undefined;
    const hasReviewActions = !!(aiReviewHeader?.action || (aiReviewHeader && reviewConfig?.showEditButton));
    const approvalBlocked = !!aiReviewHeader?.action && status === DocumentStatus.PENDING_REVIEW && openSuggestionsCount > 0;
    const openComments = () => {
      setSidebarView('threads');
      if (isMobile) {
        setOpenMobile(true);
        setTimeout(() => document.getElementById('document-panel-threads')?.scrollIntoView({ block: 'start' }), 350);
      } else {
        setSidebarOpen(true);
      }
    };

    // The same toolbar for both panes: one hook each, pointed at the editor of
    // the pane and the box it floats over.
    const sourceFormatting = useFormattingToolbar({
      editorRef: sourceEditorRef,
      containerRef: sourceContainerRef,
      enabled: isSourceEditing,
    });
    const translationFormatting = useFormattingToolbar({
      editorRef: translationEditorRef,
      containerRef: translationContainerRef,
      enabled: formattingEnabled,
    });

    return (
      <>
        <div
          className={cn(
            'flex min-w-0 flex-1 flex-col gap-2 bg-workspace p-2 md:grid md:grid-cols-2',
            isZen && 'h-full',
            aiReviewHeader && 'gap-3 md:grid-rows-[auto_auto_minmax(0,1fr)] md:p-4',
            hasReviewActions && 'pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-4',
          )}
        >
          {aiReviewHeader && machineTranslation && (
            <AiReviewHeader
              {...aiReviewHeader}
              inReview={status === DocumentStatus.PENDING_REVIEW}
              model={machineTranslation.model}
              mounted={mounted}
              reference={reference}
              editing={isReviewEditing}
              editActions={translationEditActions}
              editButtonRef={editTranslationButtonRef}
              onEdit={reviewConfig?.showEditButton && reviewConfig.canEdit ? () => enterReviewEditMode() : undefined}
              editDisabled={reviewConfig?.editDisabled}
              onReferenceChange={changeReference}
              blockedByComments={approvalBlocked}
              openComments={openSuggestionsCount}
              onOpenComments={openComments}
              onOpenPanel={hasPanel && panelHidden ? toggleSidebar : undefined}
            />
          )}

          <Tabs
            value={mobilePane}
            onValueChange={(value) => {
              const pane = value as MobilePane;
              setMobilePane(pane);
              if (aiReviewHeader && pane !== 'translation') changeReference(pane);
            }}
            className="shrink-0 md:hidden"
          >
            <TabsList
              className={cn('grid w-full', aiReviewHeader ? 'grid-cols-3' : 'grid-cols-2')}
              aria-label="Document panes"
            >
              {aiReviewHeader && <TabsTrigger value="translation">Translation</TabsTrigger>}
              <TabsTrigger value="source">Source</TabsTrigger>
              {aiReviewHeader
                ? <TabsTrigger value="ai-draft">AI draft</TabsTrigger>
                : <TabsTrigger value="translation">Translation</TabsTrigger>}
            </TabsList>
          </Tabs>

          {machineTranslation && aiReviewHeader && (
            <Card className={cn(paneClassName, mobilePane === 'ai-draft' ? 'flex' : 'hidden', comparingAiDraft ? 'md:flex' : 'md:hidden')}>
              <div className={cn(paneHeaderClassName, 'min-h-12 bg-muted/30 md:min-h-14')}>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-medium">Original AI draft</h2>
                  {machineTranslation.content === translationContent && <Badge variant="outline">No changes yet</Badge>}
                </div>
                <div className={paneActionsClassName}>
                  {!isYaml && !isReviewEditing && (
                    <PaneTabs
                      mounted={mounted}
                      label="AI draft format"
                      tabs={REVIEW_FORMAT_TABS}
                      value={aiComparisonFormat}
                      onValueChange={changeReviewFormat}
                    />
                  )}
                  <CopyAllButton pane="ai-draft" text={machineTranslation.content} format={copyFormat} />
                </div>
              </div>
              <div className={bodyClassName}>
                <div className={cn('h-full', aiComparisonFormat === 'formatted' && !isReviewEditing && !isYaml && 'hidden')}>
                  <RawEditorPane
                    ariaLabel="Original AI draft"
                    value={machineTranslation.content}
                    language={contentLanguage}
                    comparison={comparison?.original}
                    lint={false}
                    readOnly
                    fullHeight
                  />
                </div>
                {!isYaml && <ReaderPreview className={cn((aiComparisonFormat !== 'formatted' || isReviewEditing) && 'hidden')} content={aiFormatted} />}
              </div>
            </Card>
          )}

          <Card className={cn(
            paneClassName,
            aiReviewHeader
              ? cn(mobilePane === 'source' ? 'flex' : 'hidden', comparingAiDraft ? 'md:hidden' : 'md:flex')
              : paneVisibility(sourcePaneVisible),
          )}>
            <div className={cn(paneHeaderClassName, aiReviewHeader && 'min-h-12 bg-muted/30 md:min-h-14')}>
              {/* The mobile switcher above already names this pane; the language
                  badge below still travels with the header. */}
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="hidden min-w-0 truncate text-sm font-medium md:block">Source</h2>
                {sourceBadge}
                {showCursorSync && (
                  <CursorSync
                    line={sourceLine}
                    otherLine={syncedTranslationLine ?? translationLine}
                    title={`Source line ${sourceLine} ↔ translation line ${syncedTranslationLine ?? translationLine}`}
                  />
                )}
              </div>
              <div className={paneActionsClassName}>
                {!isSourceEditing && !isYaml && (
                  <PaneTabs
                    mounted={mounted}
                    value={sourceViewMode}
                    onValueChange={setSourceViewMode}
                    label={aiReviewHeader ? 'Source format' : undefined}
                    tabs={aiReviewHeader ? REVIEW_FORMAT_TABS : [
                      { value: 'raw', label: 'Markdown', icon: <FileCode /> },
                      { value: 'formatted', label: 'Preview', icon: <Eye /> },
                    ]}
                  />
                )}
                {canEditSource && !isSourceEditing && (
                  <>
                    <Button variant="outline" size="sm" onClick={enterSourceEditMode}>
                      <Edit />
                      Edit
                    </Button>
                    {/* <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="outline">
                        <Trash2 />
                        Delete
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete Source Version</AlertDialogTitle>
                        <AlertDialogDescription>
                          Are you sure you want to delete this source version? This action cannot be undone.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleSourceDelete}>Delete</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog> */}
                  </>
                )}
                {isSourceEditing && (
                  <>
                    <Button variant="outline" size="sm" onClick={handleSourceSave} disabled={sourceSaving}>
                      <Save />
                      {sourceSaving ? 'Saving...' : 'Save'}
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleSourceCancel} disabled={sourceSaving}>
                      <X />
                      Cancel
                    </Button>
                  </>
                )}
                {/* Last in the row, so it keeps its place while Edit turns
                    into Save and Cancel. What is being edited is what gets
                    copied. */}
                {canSuggestAlternative && !alternativeExcerpt && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Suggest an AI translation from the source"
                    title="Suggest an AI translation from the source"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      const selected = getSourceExcerpt(
                        sourceViewMode === 'formatted' ? sourcePreviewRef.current : null,
                        sourceEditorRef.current,
                        true,
                      );
                      if (selected) setAlternativeExcerpt(selected.text);
                      else toast.info('Select English text in the source to generate an alternative.');
                    }}
                  >
                    <Sparkles />
                  </Button>
                )}
                <CopyAllButton pane="source" text={isSourceEditing ? sourceEditValue : sourceContent} format={copyFormat} />
                {sourceHeaderExtra}
              </div>
            </div>
            {translationAlternative && alternativeExcerpt && (
              <TranslationAlternative
                key={alternativeExcerpt}
                {...translationAlternative}
                excerpt={alternativeExcerpt}
                visible={!replacement}
                onClose={() => setAlternativeExcerpt(null)}
                onChoose={chooseReplacement}
              />
            )}
            <div ref={sourceContainerRef} className={bodyClassName}>
              {canSuggestAlternative && !alternativeExcerpt && (isMobile ? mobilePane === 'source' : !comparingAiDraft) && (
                <SourceAlternativeButton
                  containerRef={sourceContainerRef}
                  previewRef={sourcePreviewRef}
                  editorRef={sourceEditorRef}
                  formatted={sourceViewMode === 'formatted'}
                  onOpen={setAlternativeExcerpt}
                />
              )}
              {sourceFormatting.position && (
                <FormattingToolbar
                  position={sourceFormatting.position}
                  active={sourceFormatting.active}
                  containerRef={sourceContainerRef}
                  onFormat={sourceFormatting.onFormat}
                />
              )}
              {isSourceEditing ? (
                <RawEditorPane
                  ariaLabel="Source text"
                  ref={sourceEditorRef}
                  value={sourceEditValue}
                  onChange={handleSourceEditChange}
                  onSelectionChange={sourceFormatting.onSelectionChange}
                  currentLine={sourceLine}
                  highlightLine={syncedSourceLine}
                  onCursorChange={handleSourceCursorChange}
                  fullHeight
                  language={contentLanguage}
                  isSource
                  onDiagnosticsChange={setSourceDiagnostics}
                  onOpenGuide={onOpenGuide}
                  footer={
                    <LintStatusBar
                      diagnostics={sourcePaneDiagnostics}
                      onFixAll={() => sourceEditorRef.current?.fixAll()}
                    />
                  }
                />
              ) : !isYaml && sourceViewMode === 'formatted' ? (
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="min-h-0 flex-1 overflow-hidden">
                    <ReaderPreview viewportRef={sourcePreviewRef} content={sourceFormattedContent} />
                  </div>
                  <LintStatusBar diagnostics={sourcePaneDiagnostics} />
                </div>
              ) : (
                <RawEditorPane
                  ariaLabel="Source text"
                  ref={sourceEditorRef}
                  value={sourceContent}
                  readOnly
                  language={contentLanguage}
                  currentLine={sourceLine}
                  highlightLine={syncedSourceLine}
                  onCursorChange={handleSourceCursorChange}
                  fullHeight
                  isSource
                  onDiagnosticsChange={setSourceDiagnostics}
                  onOpenGuide={onOpenGuide}
                  footer={
                    <LintStatusBar
                      diagnostics={sourcePaneDiagnostics}
                      onFixAll={() => sourceEditorRef.current?.fixAll()}
                    />
                  }
                />
              )}
            </div>
          </Card>

          <Card className={cn(
            paneClassName,
            aiReviewHeader ? mobilePane === 'translation' ? 'flex' : 'hidden md:flex' : paneVisibility(translationPaneVisible),
          )}>
            <div className={cn(paneHeaderClassName, aiReviewHeader && 'min-h-12 bg-muted/30 md:min-h-14')}>
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="hidden min-w-0 truncate text-sm font-medium md:block">Translation</h2>
                {translationBadge}
                {showCursorSync && (
                  <CursorSync
                    line={translationLine}
                    otherLine={syncedSourceLine ?? sourceLine}
                    title={`Translation line ${translationLine} ↔ source line ${syncedSourceLine ?? sourceLine}`}
                  />
                )}
              </div>
              <div className={paneActionsClassName}>
                {variant === 'translate' ? (
                  isYaml ? null : (
                    <PaneTabs
                      mounted={mounted}
                      value={translateTab}
                      onValueChange={setTranslateTab}
                      tabs={[
                        { value: 'edit', label: 'Edit', icon: <FileEdit /> },
                        { value: 'preview', label: 'Preview', icon: <Eye /> },
                      ]}
                    />
                  )
                ) : aiReviewHeader ? (
                  showingAudioText ? (
                    <Button variant="outline" size="sm" onClick={() => requestLeaveAudioText(() => setReviewViewMode('review'))}>
                      Back to translation
                    </Button>
                  ) : isReviewEditing ? (
                    <Badge variant="outline">Editing {copyFormat}</Badge>
                  ) : !isYaml ? (
                    <PaneTabs
                      mounted={mounted}
                      label="Translation format"
                      tabs={REVIEW_FORMAT_TABS}
                      value={comparisonFormat}
                      onValueChange={changeReviewFormat}
                    />
                  ) : null
                ) : !isReviewEditing && (!isYaml || machineTranslation) ? (
                  // A YAML document has no Live view or audio, but a drafted
                  // one still needs the way to its changes from the AI.
                  <PaneTabs
                    mounted={mounted}
                    value={reviewViewMode}
                    onValueChange={(next) => {
                      if (reviewViewMode === 'audio' && next !== 'audio') {
                        requestLeaveAudioText(() => setReviewViewMode(next));
                        return;
                      }
                      setReviewViewMode(next);
                    }}
                    tabs={[
                      ...(isYaml ? [] : [{ value: 'formatted' as const, label: 'Live' }]),
                      {
                        value: 'review',
                        label: (
                          <>
                            Review
                            {openSuggestionsCount > 0 && (
                              <Badge variant="default" className="h-4 min-w-4 px-1 text-[10px]">
                                {openSuggestionsCount}
                              </Badge>
                            )}
                          </>
                        ),
                      },
                      ...(machineTranslation && !aiReviewHeader ? [{ value: 'ai-diff' as const, label: 'Changes from AI' }] : []),
                      ...(audioTabVersionId ? [{ value: 'audio' as const, label: 'Audio text' }] : []),
                    ]}
                  />
                ) : null}
                {machineTranslation && !aiReviewHeader && (
                  <Badge
                    variant="outline"
                    className="text-info"
                    title={
                      machineTranslation.model
                        ? `Drafted by ${machineTranslation.model}. Check it before approving.`
                        : 'Drafted by AI. Check it before approving.'
                    }
                  >
                    <Sparkles aria-hidden />
                    AI-translated
                  </Badge>
                )}
                {!aiReviewHeader &&
                  variant === 'review' &&
                  reviewConfig?.showEditButton &&
                  reviewConfig.canEdit &&
                  !isReviewEditing && (
                    <Button variant="outline" size="sm" onClick={() => enterReviewEditMode()} aria-label="Edit translation">
                      <FileEdit data-icon="inline-start" />
                      Edit
                    </Button>
                  )}
                {showTranslationCopy && <CopyAllButton pane="translation" text={translationContent} format={copyFormat} />}
                {translationHeaderExtra}
                {variant === 'review' && reviewConfig?.headerExtra}
                {/* On desktop the panel folds to its own rail, so it needs no
                    button here. On mobile it is a sheet with no rail to reach
                    for, and this icon is the only way in. */}
                {!aiReviewHeader && hasPanel && !isZen && panelHidden && hasSidebar && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={openComments}
                    className="md:hidden"
                    aria-label={`Open comments, ${openSuggestionsCount} open`}
                    title="Open comments"
                  >
                    <MessageSquare data-icon="inline-start" />
                    <span className="tabular-nums">{openSuggestionsCount}</span>
                  </Button>
                )}
                {!aiReviewHeader && hasPanel && !isZen && panelHidden && !hasSidebar && (
                  <Button
                    variant="outline"
                    size="icon-sm"
                    onClick={toggleSidebar}
                    className="md:hidden"
                    aria-label="Open document panel"
                    title="Open document panel"
                  >
                    <PanelRightOpen />
                  </Button>
                )}
              </div>
            </div>

            {replacement && canSuggestAlternative && isReviewEditing && (
              <ChooseTranslationReplacement
                alternative={replacement}
                selection={replacementSelection}
                onReplace={replaceTranslationSelection}
                onBack={backToAlternative}
              />
            )}
            <div className={bodyClassName}>
              {variant === 'translate' ? (
                !translationStarted ? (
                  <Empty className="h-full border-0">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <FileEdit />
                      </EmptyMedia>
                      <EmptyTitle>{startCopy.title}</EmptyTitle>
                      <EmptyDescription>{startCopy.description}</EmptyDescription>
                    </EmptyHeader>
                    <EmptyContent>
                      <Button onClick={onStartTranslation} disabled={startingTranslation}>
                        {startingTranslation ? <Loader2 className="animate-spin" /> : <Plus />}
                        Start translation
                      </Button>
                    </EmptyContent>
                  </Empty>
                ) : isYaml || translateTab === 'edit' ? (
                  <div ref={translationContainerRef} className="relative h-full">
                    <RawEditorPane
                      ariaLabel="Translation"
                      ref={translationEditorRef}
                      value={translationContent}
                      onChange={onTranslationChange}
                      onCursorChange={handleTranslationCursorChange}
                      language={contentLanguage}
                      sourceContent={sourceContent}
                      onDiagnosticsChange={setTranslationDiagnostics}
                      footer={
                        translationHasContent ? (
                          <LintStatusBar
                            diagnostics={translationDiagnostics}
                            onFixAll={() => translationEditorRef.current?.fixAll()}
                          />
                        ) : undefined
                      }
                      placeholder={translationPlaceholder}
                      currentLine={translationLine}
                      highlightLine={syncedTranslationLine}
                      fullHeight
                      suggestions={showSuggestionDecorations ? suggestions : undefined}
                      onSuggestionClick={showSuggestionDecorations ? handleSuggestionClickInternal : undefined}
                      onSelectionChange={(range) => {
                        if (showSelectionToolbar || formattingEnabled) handleSelectionChange(range);
                        translationFormatting.onSelectionChange(range);
                      }}
                      onOpenGuide={onOpenGuide}
                    />
                    {translationFormatting.position && (
                      <FormattingToolbar
                        position={translationFormatting.position}
                        active={translationFormatting.active}
                        containerRef={translationContainerRef}
                        onFormat={translationFormatting.onFormat}
                      />
                    )}
                    {/*
                      `showSelectionToolbar`, not `canCreateSuggestions`: the
                      two toolbars share a position, and `formattingEnabled` is
                      already its negation, so this is what keeps them apart.
                      Until this pane offered formatting, a selection was only
                      ever reported when the suggestion toolbar was the one
                      that wanted it, and the wider gate never showed.
                    */}
                    {toolbarPosition && showSelectionToolbar && (
                      <SuggestionInlineToolbar
                        position={toolbarPosition}
                        containerRef={translationContainerRef}
                        onComment={() => handleCreateSuggestion(SuggestionType.COMMENT)}
                        onSuggestEdit={() => handleCreateSuggestion(SuggestionType.CHANGE)}
                      />
                    )}
                    {showSuggestionForm && selectedRange && (
                      <SuggestionFormSurface
                        title={suggestionFormType === SuggestionType.CHANGE ? 'Suggest edit' : 'Comment'}
                        containerRef={translationContainerRef}
                        onRequestClose={() => requestCloseSuggestionForm()}
                        maxWidth={384}
                        widthRatio={1}
                      >
                        <SuggestionForm
                          type={suggestionFormType}
                          initialProposedText={suggestionFormType === SuggestionType.CHANGE ? selectedText : undefined}
                          currentText={suggestionFormType === SuggestionType.CHANGE ? selectedText : undefined}
                          onSubmit={handleSuggestionFormSubmit}
                          onCancel={() => requestCloseSuggestionForm()}
                          onDirtyChange={(dirty) => {
                            suggestionFormDirtyRef.current = dirty;
                          }}
                        />
                      </SuggestionFormSurface>
                    )}
                  </div>
                ) : (
                  <ReaderPreview content={translationPreview || translationPreviewEmptyText} />
                )
              ) : isReviewEditing && !aiReviewHeader ? (
                <div className="flex h-full flex-col gap-2">
                  {/* The one translation editor on screen while editing, so it
                      is the one the source lines up with (align-lines). */}
                  <RawEditorPane
                    ref={translationEditorRef}
                    ariaLabel="Translation"
                    value={translationContent}
                    onChange={onTranslationChange}
                    onCursorChange={handleTranslationCursorChange}
                    currentLine={translationLine}
                    highlightLine={syncedTranslationLine}
                    language={contentLanguage}
                    sourceContent={sourceContent}
                    fullHeight
                    onOpenGuide={onOpenGuide}
                  />
                  {translationEditActions}
                </div>
              ) : !aiReviewHeader && audioTabVersionId && reviewViewMode === 'audio' ? (
                <AudioTextPanel
                  documentVersionId={audioTabVersionId}
                  onStateChange={onAudioTranscriptStateChange}
                  onDirtyChange={(dirty) => {
                    audioDraftDirtyRef.current = dirty;
                  }}
                />
              ) : machineTranslation && !aiReviewHeader && reviewViewMode === 'ai-diff' ? (
                <DiffEditor
                  original={machineTranslation.content}
                  modified={translationContent}
                  className="rounded-none border-0"
                />
              ) : !aiReviewHeader && !isYaml && reviewViewMode === 'formatted' ? (
                <ReaderPreview content={translationPreview} />
              ) : (
                <>
                  <div ref={translationContainerRef} className={cn('relative h-full', (showingAiPreview || showingAudioText) && 'hidden')}>
                    {selectedUserId ? (
                      // Show diff view when user filter is active
                      <SuggestionDiffViewer
                        originalContent={translationContent}
                        suggestions={suggestions}
                        selectedUserId={selectedUserId}
                        className="h-full"
                        onSuggestionClick={handleSuggestionClickInternal}
                      />
                    ) : (
                      // Show normal editor with suggestions
                      <>
                        <RawEditorPane
                          ariaLabel="Translation"
                          ref={translationEditorRef}
                          value={translationContent}
                          readOnly={!isReviewEditing}
                          onChange={isReviewEditing ? onTranslationChange : undefined}
                          comparison={comparison?.current}
                          language={contentLanguage}
                          sourceContent={sourceContent}
                          currentLine={translationLine}
                          highlightLine={syncedTranslationLine}
                          onCursorChange={handleTranslationCursorChange}
                          suggestions={isReviewEditing ? undefined : suggestions}
                          onSuggestionClick={handleSuggestionClickInternal}
                          onSelectionChange={(range) => {
                            if (replacement) {
                              const editor = translationEditorRef.current?.editor;
                              setReplacementSelection(range && editor ? editor.getTextInRange(range) : '');
                            } else if (!isReviewEditing) {
                              handleSelectionChange(range);
                            }
                          }}
                          onOpenGuide={onOpenGuide}
                        />
                        {toolbarPosition && canCreateSuggestions && !isReviewEditing && (
                          <SuggestionInlineToolbar
                            position={toolbarPosition}
                            containerRef={translationContainerRef}
                            onComment={() => handleCreateSuggestion(SuggestionType.COMMENT)}
                            onSuggestEdit={() => handleCreateSuggestion(SuggestionType.CHANGE)}
                          />
                        )}
                        {showSuggestionForm && selectedRange && (
                          <SuggestionFormSurface
                            title={suggestionFormType === SuggestionType.CHANGE ? 'Suggest edit' : 'Comment'}
                            containerRef={translationContainerRef}
                            onRequestClose={() => requestCloseSuggestionForm()}
                            widthRatio={0.75}
                          >
                            <SuggestionForm
                              type={suggestionFormType}
                              initialProposedText={
                                suggestionFormType === SuggestionType.CHANGE ? selectedText : undefined
                              }
                              currentText={suggestionFormType === SuggestionType.CHANGE ? selectedText : undefined}
                              onSubmit={handleSuggestionFormSubmit}
                              onCancel={() => requestCloseSuggestionForm()}
                              onDirtyChange={(dirty) => {
                                suggestionFormDirtyRef.current = dirty;
                              }}
                            />
                          </SuggestionFormSurface>
                        )}
                      </>
                    )}
                  </div>
                  {aiReviewHeader && !isYaml && (
                    <ReaderPreview
                      viewportRef={aiPreviewRef}
                      className={cn((!showingAiPreview || showingAudioText) && 'hidden')}
                      content={translationPreview}
                    />
                  )}
                  {aiReviewHeader && audioTabVersionId && showingAudioText && (
                    <AudioTextPanel
                      documentVersionId={audioTabVersionId}
                      onStateChange={onAudioTranscriptStateChange}
                      onDirtyChange={(dirty) => { audioDraftDirtyRef.current = dirty; }}
                    />
                  )}
                </>
              )}
            </div>
          </Card>

          <DiscardDialog prompt={authoring.discard} />
        </div>

        {/* Zen mode is the writing surface, so it carries neither sidebar: the
            shell's own nav is hidden by the overlay, and this panel is simply
            not rendered. Its header row goes with it, which is why zen mode's
            bar shows the save state. */}
        {hasPanel && !isZen && (
          <DocumentPanel
            isZen={isZen}
            targetLanguageMissing={targetLanguageMissing}
            status={panelStatus}
            hideRailComments={!!aiReviewHeader}
            openSuggestionsCount={openSuggestionsCount}
            onOpenGuide={onOpenGuide}
            onToggleZen={onToggleZen}
            panelActions={panelActions}
            header={sidebarHeader}
            actions={sidebarActions}
            summary={sidebarSummary}
            details={sidebarDetails}
            view={sidebarView}
            onViewChange={setSidebarView}
            threads={{
              show: hasSidebar,
              suggestions,
              currentUserId: currentUserId || '',
              translationContent,
              canCreateSuggestions,
              activeThreadId,
              disableReopen,
              onReply,
              onApply: aiReviewHeader && isReviewEditing ? undefined : onApplySuggestion,
              onDismiss: onDismissSuggestion,
              onReopen: (id) => onReopenSuggestion?.(id),
              onEdit: onEditSuggestion,
              onSuggestionClick: handleSuggestionClickInternal,
              onCreateGeneralThread,
            }}
          />
        )}

        {/* Mounted once for the whole editor: the lint cards and the panel
            button both open this one dialog. */}
        <MarkdownGuideDialog />
      </>
    );
  },
);
