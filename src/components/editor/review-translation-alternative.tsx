'use client';

import { cn } from '@/lib/utils';
import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Copy, Loader2, Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { suggestReviewTranslationAction } from '@/domain/translation/translation.actions';
import { TRANSLATION_EXCERPT_LIMIT, TRANSLATION_GUIDANCE_LIMIT } from '@/domain/translation/translation-excerpt.constants';
import type { CodeEditorHandle } from './code-editor';
import { selectionBox, useToolbarPlacement, type SelectionBox } from './toolbar-placement';

export function getSourceExcerpt(
  preview: HTMLElement | null,
  editor: CodeEditorHandle | null,
  allowInactiveEditor = false,
): { text: string; position: SelectionBox } | null {
  if (preview) {
    const selection = window.getSelection();
    const text = selection?.toString().trim();
    if (
      !selection?.rangeCount ||
      !text ||
      !preview.contains(selection.anchorNode) ||
      !preview.contains(selection.focusNode)
    ) {
      return null;
    }
    const rect = selection.getRangeAt(0).getBoundingClientRect();
    const viewport = preview.getBoundingClientRect();
    return {
      text,
      position: { left: rect.left, top: rect.top, bottom: rect.bottom, viewTop: viewport.top, viewBottom: viewport.bottom },
    };
  }

  const view = editor?.view;
  if (!view || view.state.selection.main.empty || (!allowInactiveEditor && !view.hasFocus)) return null;
  const { from, to } = view.state.selection.main;
  const text = view.state.sliceDoc(from, to).trim();
  return text ? { text, position: selectionBox(view) } : null;
}

export function SourceAlternativeButton({
  containerRef,
  previewRef,
  editorRef,
  formatted,
  onOpen,
}: {
  containerRef: RefObject<HTMLElement | null>;
  previewRef: RefObject<HTMLDivElement | null>;
  editorRef: RefObject<CodeEditorHandle | null>;
  formatted: boolean;
  onOpen: (excerpt: string) => void;
}) {
  const [selection, setSelection] = useState<ReturnType<typeof getSourceExcerpt>>(null);

  useEffect(() => {
    const pane = containerRef.current;
    if (!pane) return;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        setSelection(getSourceExcerpt(formatted ? previewRef.current : null, editorRef.current));
      });
    };
    update();
    // Native selection events cover the rendered reader, touch handles, and
    // keyboard selection. CodeMirror reports its full range through its view.
    document.addEventListener('selectionchange', update);
    pane.addEventListener('pointerup', update);
    pane.addEventListener('keyup', update);
    pane.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('selectionchange', update);
      pane.removeEventListener('pointerup', update);
      pane.removeEventListener('keyup', update);
      pane.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, [containerRef, previewRef, editorRef, formatted]);

  if (!selection) return null;

  return (
    <AlternativeSelectionToolbar
      containerRef={containerRef}
      position={selection.position}
      onOpen={() => onOpen(selection.text)}
    />
  );
}

function AlternativeSelectionToolbar({
  containerRef,
  position,
  onOpen,
}: {
  containerRef: RefObject<HTMLElement | null>;
  position: SelectionBox;
  onOpen: () => void;
}) {
  const toolbarRef = useRef<HTMLDivElement>(null);
  const coords = useToolbarPlacement(toolbarRef, position, containerRef);
  return createPortal(
    <div
      ref={toolbarRef}
      aria-hidden={!coords}
      className="fixed z-40 rounded-lg border bg-popover p-1 shadow-md"
      style={{ top: coords?.top, left: coords?.left, visibility: coords ? undefined : 'hidden' }}
      onMouseDown={(event) => event.preventDefault()}
    >
      <Button size="sm" onClick={onOpen}>
        <Sparkles data-icon="inline-start" />
        Suggest translation
      </Button>
    </div>,
    document.body,
  );
}

type AlternativeResult = Extract<Awaited<ReturnType<typeof suggestReviewTranslationAction>>, { ok: true }>;

export function TranslationAlternative({
  versionId,
  language,
  excerpt,
  visible,
  onClose,
  onChoose,
}: {
  versionId: string;
  language: string;
  excerpt: string;
  visible: boolean;
  onClose: () => void;
  onChoose: (text: string) => void;
}) {
  const titleId = useId();
  const guidanceId = useId();
  const guidanceRef = useRef<HTMLTextAreaElement>(null);
  const chooseRef = useRef<HTMLButtonElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const [guidance, setGuidance] = useState('');
  const [result, setResult] = useState<AlternativeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const tooLong = excerpt.length > TRANSLATION_EXCERPT_LIMIT;

  useEffect(() => {
    // Opening from the source selection moves keyboard and screen-reader focus
    // into the composer, without changing the translation's editor state.
    if (visible) (chooseRef.current ?? guidanceRef.current)?.focus({ preventScroll: true });
  }, [visible]);

  useEffect(() => {
    if (result) resultRef.current?.scrollIntoView({ block: 'nearest' });
  }, [result]);

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || tooLong) return;
    setError(null);
    setPending(true);
    try {
      const response = await suggestReviewTranslationAction({ versionId, sourceText: excerpt, guidance });
      if (response.ok) setResult(response);
      else setError(response.message);
    } catch {
      setError('Couldn’t generate an alternative. Check that the draft is still in review and try again.');
    } finally {
      setPending(false);
    }
  }

  async function copy() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.text);
      toast.success('Alternative copied');
    } catch {
      toast.error('Couldn’t copy. Select the alternative to copy it manually.');
    }
  }

  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        'flex max-h-[56%] shrink-0 flex-col gap-3 overflow-y-auto border-b bg-card px-4 py-3',
        !visible && 'hidden',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <h3 id={titleId} className="flex items-center gap-2 text-sm font-semibold">
          <Sparkles className="size-4" aria-hidden />
          {language} alternative
        </h3>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Close alternative"
          onClick={onClose}
          className="-mt-1 -mr-1"
        >
          <X />
        </Button>
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-xs font-medium text-muted-foreground">Selected English</p>
        <blockquote className="ph-mask max-h-20 overflow-y-auto rounded-md bg-muted px-3 py-2 text-sm whitespace-pre-wrap break-words">
          {excerpt}
        </blockquote>
      </div>
      <form onSubmit={generate} className="flex flex-col gap-3">
        <Field className="gap-1.5">
          <FieldLabel htmlFor={guidanceId}>
            Guidance <span className="font-normal text-muted-foreground">(optional)</span>
          </FieldLabel>
          <Textarea
            ref={guidanceRef}
            id={guidanceId}
            name="guidance"
            className="ph-mask max-h-28 min-h-14"
            placeholder="E.g., Use a more natural phrasing and keep the devotional tone."
            maxLength={TRANSLATION_GUIDANCE_LIMIT}
            value={guidance}
            onChange={(event) => setGuidance(event.target.value)}
            disabled={pending || tooLong}
          />
        </Field>
        {tooLong && <p role="alert" className="text-sm text-destructive">Select a shorter passage to generate an alternative.</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" variant={result ? 'outline' : 'default'} className="self-start" disabled={pending || tooLong}>
          {pending ? (
            <Loader2 data-icon="inline-start" className="animate-spin motion-reduce:animate-none" />
          ) : (
            <Sparkles data-icon="inline-start" />
          )}
          {pending ? 'Generating…' : result ? 'Generate again' : 'Generate alternative'}
        </Button>
      </form>
      <span role="status" className="sr-only">
        {pending ? 'Generating an alternative' : result ? 'Alternative ready to review' : ''}
      </span>
      {result && (
        <div ref={resultRef} className="flex flex-col gap-2 border-t pt-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className="text-sm font-medium">Suggested translation</p>
            <p className="text-xs text-muted-foreground">{result.model}</p>
          </div>
          <p className="ph-mask max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded-md bg-muted px-3 py-2 text-sm">
            {result.text}
          </p>
          {result.notices.length > 0 && (
            <p className="ph-mask text-xs text-muted-foreground">{result.notices.join(' ')}</p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button ref={chooseRef} type="button" size="sm" onClick={() => onChoose(result.text)} disabled={pending}>
              Choose text to replace
              <ArrowRight data-icon="inline-end" />
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={copy}>
              <Copy data-icon="inline-start" />
              Copy alternative
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

export function ChooseTranslationReplacement({
  alternative,
  selection,
  onReplace,
  onBack,
}: {
  alternative: string;
  selection: string;
  onReplace: () => void;
  onBack: () => void;
}) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="flex max-h-[46%] shrink-0 flex-col gap-2 overflow-y-auto border-b bg-card px-4 py-3">
      <h3 id={titleId} className="text-sm font-semibold">Replace part of the translation</h3>
      <p className="ph-mask max-h-24 overflow-y-auto whitespace-pre-wrap break-words rounded-md bg-muted px-3 py-2 text-sm">
        {alternative}
      </p>
      <p aria-live="polite" className="text-xs text-muted-foreground">
        {selection ? (
          <>
            Replace{' '}
            <span className="ph-mask text-foreground">“{selection.length > 140 ? `${selection.slice(0, 140)}…` : selection}”</span>
          </>
        ) : 'Select the words to replace in the translation below.'}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={onReplace} disabled={!selection}>
          Replace selection
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onBack}>
          Back to alternative
        </Button>
      </div>
    </section>
  );
}
