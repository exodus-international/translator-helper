'use client';

/**
 * Loads a document's standard translations and provides them to its editor
 * (see `standard-host.ts`), owning the add/edit dialog the tools open.
 */

import type { EditorView } from '@codemirror/view';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { StandardTranslationDialog } from '@/components/standard-translation-dialog';
import { getStandardTranslationsForDocumentAction } from '@/domain/standard-translation/standard-translation.actions';
import { scriptureRanges, type TextRange } from '@/domain/scripture/passages';
import type { StandardTranslationEditorEntry } from '@/domain/standard-translation/standard-translation.repository';
import { useScriptureHost, type ScriptureHost } from './scripture-context';
import { StandardContext, type StandardHost } from './standard-host';
import type { StandardPrefill } from './standard-selection-prefill';

type Loaded = Awaited<ReturnType<typeof getStandardTranslationsForDocumentAction>>;

/** What the provider's dialog is open on, if anything. */
type DialogState = { entry: StandardTranslationEditorEntry } | { prefill: StandardPrefill } | null;

type SourceScripture = Pick<
  ScriptureHost,
  'bible' | 'bibleError' | 'sourcePassages' | 'sourceReading' | 'sourceSettled' | 'sourceUnchecked'
>;

const NO_SCRIPTURE: readonly TextRange[] = [];
const NO_BIBLE: SourceScripture = {
  bible: null,
  bibleError: false,
  sourcePassages: new Map(),
  sourceReading: null,
  sourceSettled: true,
  sourceUnchecked: 0,
};

/**
 * Where the source holds Scripture, as the AI translation takes it out before
 * it uses the entries. A language known to have no Bible has its Scripture
 * translated like any text, so nothing is kept from the entries.
 */
export function sourceScripture(source: string, scripture: SourceScripture): readonly TextRange[] {
  if (scripture.bible === null && !scripture.bibleError) return NO_SCRIPTURE;
  // No reading is only known to be none once the Bible answered for everything.
  const answered = scripture.sourceSettled && scripture.sourceUnchecked === 0;
  return scriptureRanges(source, {
    passages: scripture.sourcePassages,
    reading: scripture.sourceReading ?? (answered ? null : undefined),
  });
}

function useSourceScripture(source: string): readonly TextRange[] {
  const { bible, bibleError, sourcePassages, sourceReading, sourceSettled, sourceUnchecked } =
    useScriptureHost() ?? NO_BIBLE;
  return useMemo(
    () => sourceScripture(source, { bible, bibleError, sourcePassages, sourceReading, sourceSettled, sourceUnchecked }),
    [source, bible, bibleError, sourcePassages, sourceReading, sourceSettled, sourceUnchecked],
  );
}

export function StandardProvider({
  documentId,
  language,
  sourceContent,
  editable = true,
  requestEditor,
  load = getStandardTranslationsForDocumentAction,
  children,
}: {
  documentId: string;
  /** The target language; nothing is loaded without one. */
  language: { id: string; code: string; name: string } | null;
  sourceContent: string;
  editable?: boolean;
  /** Brings the translation editor on screen, for a tool used from Preview. */
  requestEditor?: () => void;
  /** The action that reads the entries, replaceable so a test can provide them. */
  load?: typeof getStandardTranslationsForDocumentAction;
  children: ReactNode;
}) {
  const [loaded, setLoaded] = useState<{ key: string; data: Loaded | null }>();
  const [view, setView] = useState<EditorView | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [attempt, setAttempt] = useState(0);
  const [reportedEditable, reportEditable] = useState<boolean>();
  const canEdit = reportedEditable ?? editable;
  const languageId = language?.id ?? '';
  // Re-reading after an edit keeps the entries on screen until the new ones arrive.
  const key = `${documentId}\u0000${languageId}`;

  useEffect(() => {
    if (!languageId) return;
    let cancelled = false;
    load({ documentId, languageId }).then(
      // Null for someone outside the language's team: no tools.
      (data) => !cancelled && setLoaded({ key, data }),
      (error) => {
        if (cancelled) return;
        console.error('Standard translations could not be read', error);
        // A re-read that fails keeps the entries already on screen; a first read leaves the editor without the tools.
        setLoaded((current) => (current?.key === key && current.data ? current : { key, data: null }));
        if (attempt > 0) toast.error('The standard translations could not be refreshed; reload the page to see the latest.');
      },
    );
    return () => {
      cancelled = true;
    };
  }, [documentId, languageId, key, attempt, load]);

  const data = loaded?.key === key ? loaded.data : null;
  const scripture = useSourceScripture(sourceContent);

  const editEntry = useCallback((entry: StandardTranslationEditorEntry) => setDialog({ entry }), []);
  const addEntry = useCallback((prefill: StandardPrefill) => setDialog({ prefill }), []);

  const registerView = useCallback((next: EditorView) => {
    setView(next);
    return () => setView((current) => (current === next ? null : current));
  }, []);

  const value = useMemo<StandardHost | null>(
    () =>
      language && data
        ? {
            language,
            entries: data.entries,
            projects: data.projects,
            sourceContent,
            scripture,
            view,
            registerView,
            editable: canEdit,
            requestEditor,
            reportEditable,
            editEntry,
            addEntry,
          }
        : null,
    [language, data, sourceContent, scripture, view, registerView, canEdit, requestEditor, editEntry, addEntry],
  );

  const prefill = dialog && 'prefill' in dialog ? dialog.prefill : null;
  const editing = dialog && 'entry' in dialog ? dialog.entry : null;
  // Always the same tree, the entries loaded or not: wrapping the editor only
  // once they arrive would remount it, and with it whatever it held unsaved.
  return (
    <StandardContext.Provider value={value}>
      {children}
      {value && (
        <StandardTranslationDialog
          open={dialog !== null}
          onOpenChange={(open) => !open && setDialog(null)}
          language={value.language}
          projects={value.projects}
          entry={editing}
          initial={prefill ? { ...prefill, sourceProjectId: null } : undefined}
          hint={prefill?.hint}
          onSaved={() => {
            setDialog(null);
            setAttempt((n) => n + 1);
          }}
        />
      )}
    </StandardContext.Provider>
  );
}
