import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { UserSelect } from '@/components/user-select';
import { updateTeamAssignmentAction } from '@/domain/document-version/document-version.actions';
import { capture } from '@/lib/analytics';
import { UserRoundPen } from 'lucide-react';
import { useId, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { workItem, type AssignmentControls, type AssignmentTeam, type WorkItem } from './work';

function dateInput(date: Date | null) {
  return date?.toISOString().slice(0, 10) ?? '';
}

interface AssignmentProps {
  item: WorkItem;
  team: AssignmentTeam;
  controls: AssignmentControls;
}

export function AssignmentDialog({ item, team, controls }: AssignmentProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [saving, startSaving] = useTransition();
  const [error, setError] = useState('');
  const [translator, setTranslator] = useState('');
  const [reviewer, setReviewer] = useState('');
  const [deadline, setDeadline] = useState('');
  const [reviewDeadline, setReviewDeadline] = useState('');
  const action = !item.translator || (team.reviewers && !item.reviewer) ? 'Assign' : 'Edit';

  function changeOpen(next: boolean) {
    if (saving) return;
    if (next) {
      setError('');
      setTranslator(item.translator?.id ?? '');
      setReviewer(item.reviewer?.id ?? '');
      setDeadline(dateInput(item.translationDeadline));
      setReviewDeadline(dateInput(item.reviewDeadline));
    }
    setOpen(next);
  }

  const changes = {
    ...(translator !== (item.translator?.id ?? '') && { userId: translator || null }),
    ...(deadline !== dateInput(item.translationDeadline) && { deadline: deadline || null }),
    ...(team.reviewers && reviewer !== (item.reviewer?.id ?? '') && { reviewerId: reviewer || null }),
    ...(team.reviewers &&
      reviewer &&
      reviewDeadline !== dateInput(item.reviewDeadline) && { reviewDeadline: reviewDeadline || null }),
  };
  const changed = Object.keys(changes).length > 0;

  function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving || !changed) return;
    setError('');
    startSaving(async () => {
      try {
        const result = await updateTeamAssignmentAction({
          documentId: item.document.id,
          languageId: item.language.id,
          expectedUpdatedAt: item.updatedAt || null,
          ...changes,
        });
        if (result.error) {
          setError(result.error);
          return;
        }
        controls.onSaved(workItem(item.document, item.project, item.language, result.version));
        setOpen(false);
        toast.success('Assignment updated');
        capture('document_assigned', { location: 'dashboard', has_reviewer: !!reviewer, has_deadline: !!deadline });
      } catch {
        setError('Could not save your changes. Try again or reload the team.');
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="absolute end-3 top-3 h-9 w-22 @sm:end-4 @xl:top-1/2 @xl:-translate-y-1/2 @3xl:w-9 @5xl:w-22"
            title="Manage assignment"
            aria-label={`${action === 'Assign' ? 'Assign' : 'Edit assignment for'} ${item.document.title} in ${item.language.name}`}
          />
        }
      >
        <UserRoundPen data-icon="inline-start" />
        <span className="@3xl:hidden @5xl:inline">{action}</span>
      </DialogTrigger>
      <DialogContent
        className="dashboard max-h-[90dvh] overflow-y-auto overscroll-contain rounded-xl p-4 sm:p-6 motion-reduce:transition-none"
        showCloseButton={!saving}
      >
        <DialogHeader className="min-w-0 gap-1 text-start">
          <DialogTitle className="pe-8">Manage assignment</DialogTitle>
          <DialogDescription className="text-pretty wrap-anywhere">
            {[item.document.title, item.language.name, item.project?.name].filter(Boolean).join(' · ')}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="flex min-w-0 flex-col gap-4">
          <FieldGroup className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_11rem] sm:gap-4">
            <Field className="min-w-0 gap-2">
              <FieldLabel htmlFor={`${id}-translator`}>Translator</FieldLabel>
              <UserSelect
                id={`${id}-translator`}
                value={translator}
                users={team.translators}
                current={item.translator}
                onValueChange={setTranslator}
                placeholder="Unassigned"
                disabled={saving}
                allowUnassign
                className="mt-0"
              />
            </Field>
            <Field className="min-w-0 gap-2">
              <FieldLabel htmlFor={`${id}-deadline`}>Translation deadline</FieldLabel>
              <Input
                id={`${id}-deadline`}
                type="date"
                disabled={saving}
                value={deadline}
                onChange={(event) => setDeadline(event.target.value)}
              />
            </Field>
            {team.reviewers && (
              <>
                <Field className="min-w-0 gap-2">
                  <FieldLabel htmlFor={`${id}-reviewer`}>Reviewer</FieldLabel>
                  <UserSelect
                    id={`${id}-reviewer`}
                    value={reviewer}
                    users={team.reviewers}
                    current={item.reviewer}
                    onValueChange={setReviewer}
                    placeholder="Unassigned"
                    disabled={saving}
                    allowUnassign
                    className="mt-0"
                  />
                </Field>
                <Field className="min-w-0 gap-2">
                  <FieldLabel htmlFor={`${id}-review-deadline`}>Review deadline</FieldLabel>
                  <Input
                    id={`${id}-review-deadline`}
                    type="date"
                    disabled={saving || !reviewer}
                    value={reviewer ? reviewDeadline : ''}
                    onChange={(event) => setReviewDeadline(event.target.value)}
                  />
                </Field>
              </>
            )}
          </FieldGroup>
          <div className="flex flex-col gap-1 text-sm text-muted-foreground empty:hidden">
            {team.translators.length === 0 && <p>No translators are on this language team.</p>}
            {team.reviewers?.length === 0 && <p>No eligible reviewers are on this language team.</p>}
            {!deadline && item.document.deadline && (
              <p>
                The document is due{' '}
                {item.document.deadline.toLocaleDateString('en-US', {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                  timeZone: 'UTC',
                })}{' '}
                unless you set a translation deadline.
              </p>
            )}
            {team.reviewers &&
              (item.reviewer && !reviewer ? (
                <p>Removing the reviewer also clears the review deadline.</p>
              ) : (
                <p>Leave the review deadline blank to use the translation deadline.</p>
              ))}
          </div>
          {error && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm text-destructive">
              {error}
              <Button type="button" variant="outline" onClick={controls.reload}>
                Reload team
              </Button>
            </div>
          )}
          <DialogFooter className="flex-row flex-wrap justify-end">
            <Button type="button" variant="outline" onClick={() => changeOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={!changed || saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
