import type { ReactNode, Ref } from 'react';
import { FileDiff, FileText, MessageSquare, PanelRightOpen, Sparkles } from 'lucide-react';
import { PaneTabs } from '@/components/editor/pane-tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export interface AiReviewHeaderData {
  title: string;
  sourceLanguage: string;
  action?: ReactNode;
  approvalHintId: string;
}

export function AiReviewHeader({
  title,
  action,
  approvalHintId,
  sourceLanguage,
  model,
  inReview,
  mounted,
  reference,
  editing,
  editActions,
  editButtonRef,
  editDisabled,
  blockedByComments,
  openComments,
  onEdit,
  onReferenceChange,
  onOpenComments,
  onOpenPanel,
}: AiReviewHeaderData & {
  model: string | null;
  inReview: boolean;
  mounted: boolean;
  reference: 'source' | 'ai-draft';
  editing: boolean;
  editActions?: ReactNode;
  editButtonRef?: Ref<HTMLButtonElement>;
  editDisabled?: boolean;
  blockedByComments: boolean;
  openComments: number;
  onEdit?: () => void;
  onReferenceChange: (value: 'source' | 'ai-draft') => void;
  onOpenComments: () => void;
  onOpenPanel?: () => void;
}) {
  const commentLabel = blockedByComments
    ? `Review ${openComments} open ${openComments === 1 ? 'comment' : 'comments'}`
    : 'Comments';
  return (
    <>
      <header className="col-span-full flex min-w-0 flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border bg-card px-4 py-3 sm:px-5">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:basis-52">
          <h1 className="break-words text-xl leading-tight font-semibold tracking-tight">{title}</h1>
          <div className="flex flex-wrap items-center gap-2">
            {inReview && (
              <Badge variant="outline" role="status" aria-label="Document status">
                In review
              </Badge>
            )}
            <Badge variant="secondary" title={model ? `Drafted by ${model}` : undefined}>
              <Sparkles data-icon="inline-start" />
              AI-translated
            </Badge>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button id={blockedByComments ? approvalHintId : undefined} variant="ghost" onClick={onOpenComments}>
            <MessageSquare data-icon="inline-start" />
            {commentLabel}
            {!blockedByComments && openComments > 0 && <Badge variant="secondary">{openComments}</Badge>}
          </Button>
          {onOpenPanel && (
            <Button variant="ghost" size="icon" aria-label="Open document panel" onClick={onOpenPanel} className="md:hidden">
              <PanelRightOpen />
            </Button>
          )}
          {(editing || onEdit || action) && (
            <div className="fixed inset-x-0 bottom-0 z-10 flex justify-end gap-2 border-t bg-card px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:static md:border-0 md:bg-transparent md:p-0 [&_button]:min-h-11 md:[&_button]:min-h-0">
              {editing ? (
                editActions
              ) : (
                <>
                  {onEdit && (
                    <Button ref={editButtonRef} variant="outline" onClick={onEdit} disabled={editDisabled}>
                      Edit translation
                    </Button>
                  )}
                  {action}
                </>
              )}
            </div>
          )}
        </div>
      </header>
      <div className="col-span-full hidden md:block">
        <PaneTabs
          value={reference}
          onValueChange={onReferenceChange}
          mounted={mounted}
          label="Compare translation against"
          tabs={[
            { value: 'source', label: `${sourceLanguage} source`, icon: <FileText aria-hidden /> },
            { value: 'ai-draft', label: 'Original AI draft', icon: <FileDiff aria-hidden /> },
          ]}
        />
      </div>
    </>
  );
}
