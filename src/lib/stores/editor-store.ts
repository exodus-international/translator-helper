import { actionErrorMessage } from '@/lib/action-error';
import { isRedirectError } from 'next/dist/client/components/redirect-error';
import { createStore } from 'zustand';
import type { SuggestionWithUser } from '@/domain/suggestion/suggestion.types';
import type {
  assignDocumentVersionAction,
  assignReviewerToVersionAction,
  assignTranslatorToVersionAction,
  submitForReviewAction,
  updateDocumentVersionAction,
} from '@/domain/document-version/document-version.actions';
import type {
  applySuggestionAction,
  createSuggestionAction,
  createSuggestionReplyAction,
  dismissSuggestionAction,
  getSuggestionsByDocumentVersionAction,
  reopenSuggestionAction,
} from '@/domain/suggestion/suggestion.actions';
import type {
  getProjectReviewersAction,
  listTranslationProjectMembersAction,
} from '@/domain/user-language/user-language.actions';
import type { deleteDocumentAction } from '@/domain/document/document.actions';
import type { translateDocumentAction } from '@/domain/translation/translation.actions';
import type { getAudioTranscriptStateAction } from '@/domain/audio/audio.actions';
import type { AudioTranscriptState } from '@/domain/audio/audio.types';
import { DocumentStatus, SuggestionType } from '@/generated/prisma/enums';
import type { AnalyticsEvent, AnalyticsProperties } from '@/lib/analytics';
import { clearDraft, readDraft, writeDraft, type Draft, type DraftStorage } from './editor-draft';
import { isRefusal, throwIfRefused } from '@/lib/action-refusal';

/** Stays until closed, so there is time to copy a manager's email out of it. */
const STAYS_OPEN = { duration: Infinity, closeButton: true };

/** Standard translation notes shown one toast each after an AI draft; the rest are counted. */
const MAX_STANDARD_NOTICES = 3;

// ─── Types ───────────────────────────────────────────────────

export type LoadingKey =
  | 'save'
  | 'sourceSave'
  | 'applySuggestion'
  | 'dismissSuggestion'
  | 'reopenSuggestion'
  | 'submitForReview'
  | 'assignTranslator'
  | 'assignReviewer'
  | 'setDeadline'
  | 'startTranslation'
  | 'aiTranslate'
  | 'deleteTranslation'
  | 'deleteSource';

export interface MemberInfo {
  id: string;
  userId?: string;
  user: { id: string; name: string | null; email: string; image?: string | null };
}

type DialogState =
  | { type: 'closed' }
  | { type: 'submitReview'; reviewers: MemberInfo[] }
  | { type: 'assignTranslator'; members: MemberInfo[] }
  | { type: 'assignReviewer'; candidates: MemberInfo[] }
  | { type: 'deadline' };

export interface EditorStoreConfig {
  documentId: string;
  /** Title, source language and filename feed the AI translate prompt. */
  documentTitle: string;
  sourceLanguageName: string;
  originalFilename: string | null;
  /** The language this editor page translates into; the first version is created for it. */
  targetLanguageId: string;
  targetVersion: any | null;
  sourceContent: string;
  initialSuggestions: any[];
  translationProjectId: string | null;
  /** Version id when the Audio text tab is reachable here, null when it is not. */
  audioTextVersionId: string | null;
}

/**
 * Everything the store reaches outside itself: the server actions it calls,
 * the toasts it shows and the analytics it sends.
 *
 * The store never imports these at runtime. `editor-store.deps.ts` binds the
 * real ones for the app, and a test hands in fakes, so the store's own
 * behaviour -- what is dirty, what is queued, what a race keeps -- runs in
 * milliseconds with no server, no Prisma and no DOM.
 */
export interface EditorStoreDeps {
  assignDocumentVersion: typeof assignDocumentVersionAction;
  updateDocumentVersion: typeof updateDocumentVersionAction;
  submitForReview: typeof submitForReviewAction;
  assignReviewerToVersion: typeof assignReviewerToVersionAction;
  assignTranslatorToVersion: typeof assignTranslatorToVersionAction;
  applySuggestion: typeof applySuggestionAction;
  createSuggestion: typeof createSuggestionAction;
  createSuggestionReply: typeof createSuggestionReplyAction;
  dismissSuggestion: typeof dismissSuggestionAction;
  getSuggestionsByDocumentVersion: typeof getSuggestionsByDocumentVersionAction;
  reopenSuggestion: typeof reopenSuggestionAction;
  getProjectReviewers: typeof getProjectReviewersAction;
  listTranslationProjectMembers: typeof listTranslationProjectMembersAction;
  deleteDocument: typeof deleteDocumentAction;
  translateDocument: typeof translateDocumentAction;
  getAudioTranscriptState: typeof getAudioTranscriptStateAction;
  notify: {
    success: (message: string) => void;
    error: (message: string, options?: { duration?: number; closeButton?: boolean }) => void;
    warning: (message: string) => void;
  };
  capture: (event: AnalyticsEvent, properties?: AnalyticsProperties) => void;
  /** Where unsaved text is kept until it is saved. Without it, nothing is kept. */
  drafts?: DraftStorage;
}

// ─── State ───────────────────────────────────────────────────

interface EditorState {
  // Core
  targetVersion: any | null;
  content: string;
  savedContent: string;
  suggestions: SuggestionWithUser[];
  sourceEditContent: string;
  /** When the last successful save landed, manual or auto. */
  lastSavedAt: Date | null;

  // Loading & dialogs
  loading: Set<LoadingKey>;
  dialog: DialogState;

  /**
   * Set when something outside the viewer asks it to show a particular tab —
   * the audio card linking to the Audio text tab. The viewer clears it once it
   * has switched, so it reads as a request rather than a second source of
   * truth for which tab is open.
   */
  requestedTranslationView: 'audio' | null;

  /**
   * Whether this version's transcript is generated or hand-edited. Kept here
   * rather than in the audio card because the card is not the only thing that
   * changes it: saving or resetting in the Audio text tab has to move the
   * badge too, and the two are in different parts of the tree.
   */
  audioTranscriptState: AudioTranscriptState | null;

  /**
   * The Markdown guide is opened from two places that cannot see each other:
   * its button in the header, and the lint tooltip inside CodeMirror — which is
   * plain DOM, not React. One flag in the store keeps them from growing a
   * second way to open it.
   */
  markdownGuideOpen: boolean;

  /**
   * Unsaved text left over from an earlier visit to this version (usually one
   * that ended at the login page), waiting for the reader to restore or
   * discard it. The editor never puts it in place on its own.
   */
  draftOffer: Draft | null;

  /**
   * What the last AI draft says about its Scripture: what the Bible could not
   * supply, which numbering a psalm was read in, what the model dropped. Kept
   * for the Scripture check to list until dismissed, since toasts are gone
   * before the translator has worked through them.
   */
  scriptureNotices: string[];

  // Config (set once at init)
  documentId: string;
  targetLanguageId: string;
  translationProjectId: string | null;
  audioTextVersionId: string | null;
}

// ─── Actions ─────────────────────────────────────────────────

interface EditorActions {
  requestTranslationView: (view: 'audio' | null) => void;
  setMarkdownGuideOpen: (open: boolean) => void;
  dismissScriptureNotices: () => void;

  // Audio transcript
  setAudioTranscriptState: (state: AudioTranscriptState) => void;
  loadAudioTranscriptState: (documentVersionId: string) => Promise<void>;

  // Content
  setContent: (content: string) => void;
  setSourceEditContent: (content: string) => void;
  /** Puts the offered draft into the editor as unsaved changes. */
  restoreDraft: () => void;
  /** Throws the offered draft away. */
  discardDraft: () => void;

  // Version
  setTargetVersion: (version: any) => void;
  /** Creates this language's first version and opens the editor on it. */
  startTranslation: () => Promise<void>;
  /** Drafts (or re-drafts) the translation with the model, into the editor. */
  translateWithAi: () => Promise<void>;
  handleStatusChange: (status: DocumentStatus) => void;

  // Save
  saveContent: (trigger?: 'manual' | 'auto') => Promise<void>;
  saveSource: (sourceVersionId: string) => Promise<void>;
  deleteSource: () => Promise<void>;

  // Suggestions
  applySuggestion: (suggestionId: string) => Promise<void>;
  dismissSuggestion: (suggestionId: string, reason?: string) => Promise<void>;
  reopenSuggestion: (suggestionId: string) => Promise<void>;
  createSuggestion: (data: {
    comment: string;
    proposedText?: string;
    type: SuggestionType;
    range: { startLine: number; startColumn: number; endLine: number; endColumn: number };
    version: number;
  }) => Promise<void>;
  createGeneralThread: (comment: string) => Promise<void>;
  replySuggestion: (suggestionId: string, content: string) => Promise<void>;
  reloadSuggestions: () => Promise<void>;

  // Dialogs
  openReviewDialog: () => Promise<void>;
  submitForReview: (reviewerId?: string) => Promise<void>;
  openAssignTranslatorDialog: () => Promise<void>;
  assignTranslator: (userId: string, deadline?: string) => Promise<void>;
  unassignTranslator: () => Promise<void>;
  openAssignReviewerDialog: () => Promise<void>;
  /** `reviewDeadline` is a `yyyy-mm-dd` date; empty clears it. */
  assignReviewer: (userId: string, reviewDeadline?: string) => Promise<void>;
  unassignReviewer: () => Promise<void>;
  /** Opens the small modal that sets or clears this version's deadline. */
  openDeadlineDialog: () => void;
  setDeadline: (deadline: Date | null) => Promise<void>;
  closeDialog: () => void;

  // Loading helpers
  isLoading: (key: LoadingKey) => boolean;
  isAnyLoading: () => boolean;

  // Computed
  isDirty: () => boolean;
  saveStatus: () => 'saved' | 'unsaved' | 'saving' | 'error';
}

export type EditorStore = EditorState & EditorActions;

// ─── Helpers ─────────────────────────────────────────────────

function normalizeSuggestions(raw: any[]): SuggestionWithUser[] {
  return raw.map((s) => ({
    ...s,
    createdAt: s.createdAt instanceof Date ? s.createdAt.toISOString() : s.createdAt,
    replies: (s.replies || []).map((r: any) => ({
      ...r,
      createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
    })),
  }));
}

function addLoading(state: EditorState, key: LoadingKey): Partial<EditorState> {
  const next = new Set(state.loading);
  next.add(key);
  return { loading: next };
}

function removeLoading(state: EditorState, key: LoadingKey): Partial<EditorState> {
  const next = new Set(state.loading);
  next.delete(key);
  return { loading: next };
}

/**
 * Writes anything typed but not yet saved, before an action that replaces the
 * document with the server's copy. Returns false when the write failed, in
 * which case the caller must not go on and overwrite the edits it has just
 * failed to preserve.
 */
async function flushPendingEdits(get: () => EditorStore): Promise<boolean> {
  const { content, savedContent } = get();
  if (content === savedContent) return true;
  try {
    await get().saveContent('auto');
    return true;
  } catch {
    // `saveContent` has already told the reader why.
    return false;
  }
}

// ─── Store factory ───────────────────────────────────────────

export function createEditorStore(config: EditorStoreConfig, deps: EditorStoreDeps) {
  const initialContent = config.targetVersion?.content || '';
  // Both audio cards (the sidebar summary and the details panel) mount at once
  // and both want this. Fetch it for whoever asks first and hand the same
  // promise to the second.
  let transcriptStateRequest: Promise<void> | null = null;
  /** The write currently in flight, so the next one can queue behind it. */
  let pendingSave: Promise<void> | null = null;
  const drafts = deps.drafts ?? null;

  // Every editor event names the document and version it is about, so PostHog
  // can follow one document from translation through review to deploy.
  const track = (event: AnalyticsEvent, properties?: AnalyticsProperties) =>
    deps.capture(event, {
      documentId: config.documentId,
      documentVersionId: store.getState().targetVersion?.id ?? null,
      ...properties,
    });

  const store = createStore<EditorStore>()((set, get) => ({
    // ─── Initial state ─────────────────────────────────
    targetVersion: config.targetVersion,
    content: initialContent,
    savedContent: initialContent,
    lastSavedAt: null,
    suggestions: normalizeSuggestions(config.initialSuggestions),
    sourceEditContent: config.sourceContent,
    loading: new Set<LoadingKey>(),
    dialog: { type: 'closed' },
    requestedTranslationView: null,
    audioTranscriptState: null,
    markdownGuideOpen: false,
    draftOffer: config.targetVersion ? readDraft(drafts, config.targetVersion.id, initialContent) : null,
    scriptureNotices: [],
    documentId: config.documentId,
    targetLanguageId: config.targetLanguageId,
    translationProjectId: config.translationProjectId,
    audioTextVersionId: config.audioTextVersionId,

    // ─── Content ───────────────────────────────────────
    setContent: (content) => set({ content }),
    restoreDraft: () => {
      const { draftOffer } = get();
      if (draftOffer) set({ content: draftOffer.content, draftOffer: null });
    },
    discardDraft: () => {
      const { targetVersion } = get();
      if (targetVersion) clearDraft(drafts, targetVersion.id);
      set({ draftOffer: null });
    },
    setSourceEditContent: (sourceEditContent) => set({ sourceEditContent }),
    setMarkdownGuideOpen: (markdownGuideOpen) => set({ markdownGuideOpen }),
    dismissScriptureNotices: () => set({ scriptureNotices: [] }),

    // ─── Version ───────────────────────────────────────
    setTargetVersion: (version) => set({ targetVersion: version }),

    startTranslation: async () => {
      const { documentId, targetLanguageId } = get();
      if (!targetLanguageId) {
        deps.notify.warning('Please select a target language first');
        return;
      }
      // Two controls offer this, and a disabled attribute only takes effect on
      // the next render: without this the second click of a double-click, or
      // the panel's button racing the header's, sends a second assign for the
      // same document and language.
      if (get().isLoading('startTranslation')) return;

      set(addLoading(get(), 'startTranslation'));
      try {
        const version = throwIfRefused(await deps.assignDocumentVersion({
          documentId,
          languageId: targetLanguageId,
          content: '',
        }));
        set({
          targetVersion: version,
          content: version.content ?? '',
          savedContent: version.content ?? '',
          lastSavedAt: null,
          ...removeLoading(get(), 'startTranslation'),
        });
        track('translation_started');
      } catch (error: any) {
        set(removeLoading(get(), 'startTranslation'));
        deps.notify.error(actionErrorMessage(error, 'Failed to start translation'));
      }
    },

    translateWithAi: async () => {
      const { targetLanguageId } = get();
      if (!targetLanguageId) {
        deps.notify.warning('Select a target language before requesting an AI translation.');
        return;
      }
      // As in `startTranslation`: a disabled attribute only takes effect on the
      // next render, so without this the second click of a double-click spends
      // another model call on a draft that is thrown away.
      if (get().isLoading('aiTranslate')) return;

      // This replaces the whole document, so anything typed and not yet saved
      // would be thrown away -- and `savedContent` would then be the text the
      // draft replaced, leaving autosave to persist the draft over it with no
      // dirty flag left pointing at the edits. Writing them first also means
      // the model is asked to revise what the reader actually has.
      if (!(await flushPendingEdits(get))) return;

      const before = get().content;
      set(addLoading(get(), 'aiTranslate'));
      try {
        const result = await deps.translateDocument({
          documentTitle: config.documentTitle,
          sourceLanguageName: config.sourceLanguageName,
          targetLanguageId,
          sourceContent: config.sourceContent,
          currentTranslation: before || undefined,
          originalFilename: config.originalFilename ?? undefined,
          documentId: config.documentId,
        });
        // A whole document takes the model tens of seconds and the pane stays
        // editable the entire time. Whoever kept translating while they waited
        // has the only copy of that work: a version is overwritten in place,
        // so it is nowhere on the server, and the editor's undo history is the
        // only way back -- which the next remount takes with it. A draft can
        // be asked for again; those lines cannot.
        if (get().content !== before) {
          set(removeLoading(get(), 'aiTranslate'));
          deps.notify.warning('Your edits were kept -- the AI draft would have replaced them. Ask for it again to use it.');
          return;
        }
        const { notices, standardNotices } = result;
        set({ content: result.translatedContent, scriptureNotices: notices, ...removeLoading(get(), 'aiTranslate') });
        track('ai_translate_triggered', { overwrite: before.trim().length > 0 });
        deps.notify.success('AI translation generated successfully!');
        // Scripture the Bible could not supply, or the model mishandled: listed in the Scripture check.
        if (notices.length === 1) deps.notify.warning(notices[0]!);
        else if (notices.length > 1) {
          deps.notify.warning(`${notices.length} Scripture notes need checking. They are listed in the Scripture check.`);
        }
        // Standard translations the draft could not use as they are, or the model mishandled.
        for (const notice of standardNotices.slice(0, MAX_STANDARD_NOTICES)) deps.notify.warning(notice);
        if (standardNotices.length > MAX_STANDARD_NOTICES) {
          const more = standardNotices.length - MAX_STANDARD_NOTICES;
          deps.notify.warning(
            more === 1
              ? '1 more note on standard translations needs checking.'
              : `${more} more notes on standard translations need checking.`,
          );
        }
      } catch (error: any) {
        set(removeLoading(get(), 'aiTranslate'));
        deps.notify.error(actionErrorMessage(error, 'Failed to generate AI translation'));
      }
    },

    handleStatusChange: (status) => {
      const { targetVersion } = get();
      if (targetVersion) {
        set({ targetVersion: { ...targetVersion, status } });
      }
    },

    // ─── Save ──────────────────────────────────────────
    saveContent: (trigger = 'manual') => {
      const write = async () => {
        const { targetVersion, content, savedContent } = get();
        if (!targetVersion) return;
        // A save with nothing to write costs a request and a toast for no
        // reason; the save control stays clickable when clean, so this is the
        // guard that makes that honest. It is also what makes queueing cheap
        // below: a write that waited for one which already persisted the same
        // text stops here.
        if (content === savedContent) return;

        set(addLoading(get(), 'save'));
        try {
          const updated = throwIfRefused(await deps.updateDocumentVersion(targetVersion.id, { content }));
          set({
            targetVersion: updated,
            savedContent: content,
            lastSavedAt: new Date(),
            ...removeLoading(get(), 'save'),
          });
          // Only track explicit user saves; the 3s-debounced auto-save would
          // otherwise flood analytics with background events.
          if (trigger === 'manual') {
            track('translation_saved', { documentVersionId: targetVersion.id });
          }
          deps.notify.success('Translation saved successfully!');
        } catch (error: any) {
          set(removeLoading(get(), 'save'));
          // The only redirect a save gets is to the login page, after the
          // session expired. The browser is already leaving the editor, and
          // the toast outlives it. The text is not lost: the draft kept below
          // is offered back when the editor opens again.
          deps.notify.error(
            isRedirectError(error)
              ? 'You were signed out. Your unsaved changes are kept in this tab and will be offered back after you sign in.'
              : actionErrorMessage(error, 'Failed to save translation'),
          );
          throw error;
        }
      };

      // One write at a time. A version is updated in place -- the repository
      // reads the row to bump `version`, then writes the content back over it,
      // and keeps no history -- so two writes in flight at once lose the
      // counter and leave the later reply setting `targetVersion` to whichever
      // finished last. Clicking Save with the 3s autosave already armed did
      // exactly that: the hook's guard only covers a timer firing while an
      // earlier *autosave* runs, and nothing cancelled the timer when a manual
      // save started, so the request in flight had not yet moved
      // `savedContent` when the timer read it.
      const queued = (pendingSave ?? Promise.resolve()).catch(() => {}).then(write);
      // A failed write must not reject whatever queued behind it; its own
      // caller still gets the rejection, which `flushPendingEdits` reads.
      pendingSave = queued.catch(() => {});
      return queued;
    },

    saveSource: async (sourceVersionId) => {
      const { sourceEditContent } = get();
      set(addLoading(get(), 'sourceSave'));
      try {
        throwIfRefused(await deps.updateDocumentVersion(sourceVersionId, { content: sourceEditContent }));
        set(removeLoading(get(), 'sourceSave'));
        track('source_saved', { documentVersionId: sourceVersionId });
        deps.notify.success('Source document saved successfully!');
      } catch (error: any) {
        set(removeLoading(get(), 'sourceSave'));
        deps.notify.error(actionErrorMessage(error, 'Failed to save source document'));
      }
    },

    deleteSource: async () => {
      const { documentId } = get();
      set(addLoading(get(), 'deleteSource'));
      try {
        await deps.deleteDocument(documentId);
        set(removeLoading(get(), 'deleteSource'));
        track('document_deleted', { location: 'editor' });
        deps.notify.success('Document deleted successfully!');
      } catch (error: any) {
        set(removeLoading(get(), 'deleteSource'));
        deps.notify.error(actionErrorMessage(error, 'Failed to delete document'));
      }
    },

    // ─── Suggestions ───────────────────────────────────
    reloadSuggestions: async () => {
      const { targetVersion } = get();
      if (!targetVersion) return;
      try {
        const updated = await deps.getSuggestionsByDocumentVersion(targetVersion.id);
        set({ suggestions: normalizeSuggestions(updated) });
      } catch (error) {
        console.error('Error loading suggestions:', error);
      }
    },

    applySuggestion: async (suggestionId) => {
      // This and `reopenSuggestion` replace the whole document with the
      // server's copy, so anything typed and not yet saved would be thrown
      // away -- and, because `savedContent` is replaced too, the UI would read
      // "saved" over text it had just discarded, with no dirty flag left for
      // autosave to recover from. Writing the edits first loses nothing and is
      // what the reader meant anyway: the server applies the suggestion to the
      // stored version, so unsaved edits would otherwise be overwritten by a
      // suggestion applied to text that never included them.
      if (!(await flushPendingEdits(get))) return;

      set(addLoading(get(), 'applySuggestion'));
      try {
        const updatedVersion = await deps.applySuggestion({ suggestionId });
        if (isRefusal(updatedVersion)) {
          set(removeLoading(get(), 'applySuggestion'));
          deps.notify.error(updatedVersion.refused.message);
          await get().reloadSuggestions();
          return;
        }
        set({
          targetVersion: updatedVersion,
          content: updatedVersion.content,
          savedContent: updatedVersion.content,
          ...removeLoading(get(), 'applySuggestion'),
        });
        track('suggestion_applied', { suggestionId });
        deps.notify.success('Suggestion applied!');
        await get().reloadSuggestions();
      } catch (error: any) {
        set(removeLoading(get(), 'applySuggestion'));
        deps.notify.error(actionErrorMessage(error, 'Failed to apply suggestion'));
      }
    },

    dismissSuggestion: async (suggestionId, reason?) => {
      set(addLoading(get(), 'dismissSuggestion'));
      try {
        const result = await deps.dismissSuggestion({ suggestionId, dismissedReason: reason });
        set(removeLoading(get(), 'dismissSuggestion'));
        if (isRefusal(result)) {
          deps.notify.error(result.refused.message);
          await get().reloadSuggestions();
          return;
        }
        track('suggestion_dismissed', { suggestionId });
        deps.notify.success('Suggestion dismissed!');
        await get().reloadSuggestions();
      } catch (error: any) {
        set(removeLoading(get(), 'dismissSuggestion'));
        deps.notify.error(actionErrorMessage(error, 'Failed to dismiss suggestion'));
      }
    },

    reopenSuggestion: async (suggestionId) => {
      if (!(await flushPendingEdits(get))) return;

      set(addLoading(get(), 'reopenSuggestion'));
      try {
        const result = throwIfRefused(await deps.reopenSuggestion({ suggestionId }));
        if (result.updatedVersion) {
          set({
            targetVersion: result.updatedVersion,
            content: result.updatedVersion.content,
            savedContent: result.updatedVersion.content,
          });
        }
        set(removeLoading(get(), 'reopenSuggestion'));
        track('suggestion_reopened', { suggestionId });
        deps.notify.success('Suggestion reopened!');
        await get().reloadSuggestions();
      } catch (error: any) {
        set(removeLoading(get(), 'reopenSuggestion'));
        deps.notify.error(actionErrorMessage(error, 'Failed to reopen suggestion'));
      }
    },

    createSuggestion: async (data) => {
      const { targetVersion } = get();
      if (!targetVersion) return;
      // The server records the words at the range from the stored text, so
      // the stored text has to be the text the selection was made in.
      if (!(await flushPendingEdits(get))) return;
      try {
        const result = await deps.createSuggestion({
          documentVersionId: targetVersion.id,
          startLine: data.range.startLine,
          startColumn: data.range.startColumn,
          endLine: data.range.endLine,
          endColumn: data.range.endColumn,
          type: data.type,
          comment: data.comment,
          proposedText: data.proposedText,
          version: data.version,
        });
        if (isRefusal(result)) {
          deps.notify.error(result.refused.message, STAYS_OPEN);
          return;
        }
        track('suggestion_created', { type: data.type });
        deps.notify.success('Suggestion created!');
        await get().reloadSuggestions();
      } catch (error: any) {
        deps.notify.error(actionErrorMessage(error, 'Failed to create suggestion'));
      }
    },

    createGeneralThread: async (comment) => {
      const { targetVersion } = get();
      if (!targetVersion) return;
      try {
        const result = await deps.createSuggestion({
          documentVersionId: targetVersion.id,
          startLine: null,
          startColumn: null,
          endLine: null,
          endColumn: null,
          type: 'COMMENT' as SuggestionType,
          comment,
          version: targetVersion.version ?? 1,
        });
        if (isRefusal(result)) {
          deps.notify.error(result.refused.message, STAYS_OPEN);
          return;
        }
        track('general_thread_created');
        deps.notify.success('Comment added!');
        await get().reloadSuggestions();
      } catch (error: any) {
        deps.notify.error(actionErrorMessage(error, 'Failed to create comment'));
      }
    },

    replySuggestion: async (suggestionId, content) => {
      try {
        throwIfRefused(await deps.createSuggestionReply({ suggestionId, content }));
        track('suggestion_replied', { suggestionId });
        await get().reloadSuggestions();
      } catch (error: any) {
        deps.notify.error(actionErrorMessage(error, 'Failed to post reply'));
      }
    },

    // ─── Audio transcript ──────────────────────────────
    setAudioTranscriptState: (audioTranscriptState) => set({ audioTranscriptState }),

    loadAudioTranscriptState: (documentVersionId) => {
      transcriptStateRequest ??= deps.getAudioTranscriptState(documentVersionId)
        .then((state) => set({ audioTranscriptState: state }))
        // Nothing here is worth interrupting someone over: the badge just does
        // not appear, and the transcript itself is unaffected.
        .catch(() => set({ audioTranscriptState: 'generated' }));
      return transcriptStateRequest;
    },

    // ─── Dialogs ───────────────────────────────────────
    requestTranslationView: (view) => set({ requestedTranslationView: view }),

    closeDialog: () => set({ dialog: { type: 'closed' } }),

    openReviewDialog: async () => {
      const { translationProjectId } = get();
      if (!translationProjectId) return;
      try {
        const members = await deps.getProjectReviewers(translationProjectId);
        set({ dialog: { type: 'submitReview', reviewers: members } });
        track('dialog_opened', { dialog: 'submit_review' });
      } catch (error) {
        deps.notify.error('Failed to load reviewers');
      }
    },

    submitForReview: async (reviewerId?) => {
      const { targetVersion } = get();
      if (!targetVersion) return;

      set(addLoading(get(), 'submitForReview'));
      try {
        const result = await deps.submitForReview({
          versionId: targetVersion.id,
          ...(reviewerId ? { reviewerId } : {}),
        });
        if (isRefusal(result)) {
          // A stale page: show where the version is now, so it is not submitted again.
          const status = 'currentStatus' in result.refused ? result.refused.currentStatus : null;
          set({
            ...(status ? { dialog: { type: 'closed' as const }, targetVersion: { ...targetVersion, status } } : {}),
            ...removeLoading(get(), 'submitForReview'),
          });
          deps.notify.error(result.refused.message);
          return;
        }
        set({
          dialog: { type: 'closed' },
          targetVersion: { ...targetVersion, status: DocumentStatus.PENDING_REVIEW },
          ...removeLoading(get(), 'submitForReview'),
        });
        track('submitted_for_review', { has_reviewer: Boolean(reviewerId) });
        deps.notify.success('Submitted for review!');
      } catch (error: any) {
        set(removeLoading(get(), 'submitForReview'));
        deps.notify.error(actionErrorMessage(error, 'Failed to submit for review'));
      }
    },

    openAssignTranslatorDialog: async () => {
      const { translationProjectId } = get();
      if (!translationProjectId) return;
      try {
        const members = await deps.listTranslationProjectMembers(translationProjectId);
        set({ dialog: { type: 'assignTranslator', members } });
        track('dialog_opened', { dialog: 'assign_translator' });
      } catch (error) {
        deps.notify.error('Failed to load team members');
      }
    },

    assignTranslator: async (userId, deadline?) => {
      const { documentId, translationProjectId, targetVersion } = get();
      if (!translationProjectId) return;

      set(addLoading(get(), 'assignTranslator'));
      try {
        await deps.assignTranslatorToVersion({
          documentId,
          translationProjectId,
          userId,
          deadline: deadline ? new Date(deadline) : null,
        });

        // Optimistic update: find the assigned user from dialog members
        const { dialog } = get();
        if (dialog.type === 'assignTranslator' && targetVersion) {
          const assignedUser = dialog.members.find((m) => m.user.id === userId)?.user ?? null;
          set({
            targetVersion: {
              ...targetVersion,
              ...(assignedUser ? { user: assignedUser } : {}),
              deadline: deadline ? new Date(deadline) : null,
            },
          });
        }

        set({ dialog: { type: 'closed' }, ...removeLoading(get(), 'assignTranslator') });
        track('translator_assigned');
        deps.notify.success('Translator assigned!');
      } catch (error: any) {
        set(removeLoading(get(), 'assignTranslator'));
        deps.notify.error(actionErrorMessage(error, 'Failed to assign translator'));
      }
    },

    unassignTranslator: async () => {
      const { documentId, translationProjectId, targetVersion } = get();
      if (!translationProjectId) return;
      try {
        await deps.assignTranslatorToVersion({ documentId, translationProjectId, userId: null });
        if (targetVersion) {
          set({ targetVersion: { ...targetVersion, user: null } });
        }
        track('translator_unassigned');
        deps.notify.success('Translator unassigned');
      } catch (error: any) {
        deps.notify.error(actionErrorMessage(error, 'Failed to unassign translator'));
      }
    },

    openAssignReviewerDialog: async () => {
      const { translationProjectId } = get();
      if (!translationProjectId) return;
      try {
        const members = await deps.getProjectReviewers(translationProjectId);
        set({ dialog: { type: 'assignReviewer', candidates: members } });
        track('dialog_opened', { dialog: 'assign_reviewer' });
      } catch (error) {
        deps.notify.error('Failed to load reviewers');
      }
    },

    assignReviewer: async (userId, reviewDeadline?) => {
      const { targetVersion, dialog } = get();
      if (!targetVersion) return;

      set(addLoading(get(), 'assignReviewer'));
      try {
        const due = reviewDeadline ? new Date(reviewDeadline) : null;
        await deps.assignReviewerToVersion(targetVersion.id, userId, due);
        if (dialog.type === 'assignReviewer') {
          const assignedReviewer = dialog.candidates.find((m) => m.user.id === userId)?.user ?? null;
          set({
            targetVersion: {
              ...targetVersion,
              ...(assignedReviewer ? { reviewer: assignedReviewer } : {}),
              reviewDeadline: due,
            },
          });
        }
        set({ dialog: { type: 'closed' }, ...removeLoading(get(), 'assignReviewer') });
        track('reviewer_assigned');
        deps.notify.success('Reviewer assigned!');
      } catch (error: any) {
        set(removeLoading(get(), 'assignReviewer'));
        deps.notify.error(actionErrorMessage(error, 'Failed to assign reviewer'));
      }
    },

    unassignReviewer: async () => {
      const { targetVersion } = get();
      if (!targetVersion) return;
      try {
        await deps.assignReviewerToVersion(targetVersion.id, null);
        set({ targetVersion: { ...targetVersion, reviewer: null } });
        track('reviewer_unassigned');
        deps.notify.success('Reviewer unassigned');
      } catch (error: any) {
        deps.notify.error(actionErrorMessage(error, 'Failed to unassign reviewer'));
      }
    },

    // ─── Deadline ──────────────────────────────────────
    openDeadlineDialog: () => {
      set({ dialog: { type: 'deadline' } });
      track('dialog_opened', { dialog: 'deadline' });
    },

    setDeadline: async (deadline) => {
      const { documentId, translationProjectId, targetVersion } = get();
      if (!translationProjectId || !targetVersion) return;

      set(addLoading(get(), 'setDeadline'));
      try {
        // The deadline travels with the assignment, the way the translations
        // page sets it: same action, same permission, same activity entry --
        // only the translator stays whoever it already was.
        const updated = await deps.assignTranslatorToVersion({
          documentId,
          translationProjectId,
          userId: targetVersion.user?.id ?? null,
          deadline,
        });
        set({
          targetVersion: { ...targetVersion, deadline: updated?.deadline ?? deadline },
          dialog: { type: 'closed' },
          ...removeLoading(get(), 'setDeadline'),
        });
        track('dialog_opened', { dialog: 'deadline_set' });
        deps.notify.success(deadline ? 'Deadline set' : 'Deadline cleared');
      } catch (error: any) {
        set(removeLoading(get(), 'setDeadline'));
        deps.notify.error(actionErrorMessage(error, 'Failed to set the deadline'));
      }
    },

    // ─── Computed helpers ──────────────────────────────
    isLoading: (key) => get().loading.has(key),
    isAnyLoading: () => get().loading.size > 0,
    isDirty: () => get().content !== get().savedContent,
    saveStatus: () => {
      if (get().loading.has('save')) return 'saving';
      if (get().content !== get().savedContent) return 'unsaved';
      return 'saved';
    },
  }));

  // Keep a copy of the text whenever it differs from what the server has, and
  // drop it once the two agree. Kept on every change rather than when a save
  // fails, because any server action (the notification bell's poll among
  // them) can be the one that finds the session gone and leaves the page.
  // While a draft from an earlier visit waits for an answer, the stored copy
  // is that draft, and it is left alone.
  store.subscribe((state, previous) => {
    if (state.draftOffer || !state.targetVersion) return;
    if (
      state.content === previous.content &&
      state.savedContent === previous.savedContent &&
      state.targetVersion === previous.targetVersion
    ) {
      return;
    }
    if (state.content === state.savedContent) clearDraft(drafts, state.targetVersion.id);
    else writeDraft(drafts, state.targetVersion.id, { content: state.content, savedContent: state.savedContent });
  });

  return store;
}

export type EditorStoreApi = ReturnType<typeof createEditorStore>;
