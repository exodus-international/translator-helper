import { UserAvatar } from '@/components/user-avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DOCUMENT_STATUS_CONFIGS } from '@/constants/document-status';
import { getDocumentTypeConfig } from '@/constants/document-type';
import { buildDocumentPath } from '@/domain/document/document-url';
import { DocumentStatus } from '@/generated/prisma/enums';
import { cn } from '@/lib/utils';
import { ChevronLeft, ChevronRight, CircleDashed, FileText, Hourglass, UserRoundSearch } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { AssignmentDialog } from './assignment-dialog';
import type { AssignmentControls, WorkItem, WorkScope } from './work';

const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const longDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

function Deadline({ item, now }: { item: WorkItem; now: number }) {
  if (!item.deadline || item.dueAt === null) return <span className="text-muted-foreground">No deadline</span>;

  const date = item.deadline;
  const today = new Date(now);
  const overdue = item.dueAt <= now;
  const sameDay = date.toISOString().slice(0, 10) === today.toISOString().slice(0, 10);
  const formatter = date.getUTCFullYear() === today.getUTCFullYear() ? shortDate : longDate;
  return (
    <time dateTime={date.toISOString()} className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 tabular-nums">
      {overdue && <span className="font-medium text-destructive">Overdue</span>}
      {!overdue && !sameDay && <span className="sr-only">Due </span>}
      {!overdue && sameDay ? <span className="font-medium text-warning">Due today</span> : formatter.format(date)}
    </time>
  );
}

function Person({
  person,
  userId,
  role,
  current,
}: {
  current: boolean;
  person: WorkItem['owner'];
  userId: string;
  role: string;
}) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span className="text-muted-foreground @3xl:sr-only">{role}</span>
      {person ? (
        <>
          <span aria-hidden className="hidden @sm:inline-flex @xl:hidden @3xl:inline-flex">
            <UserAvatar name={person.name} image={person.image} email={person.email} size="sm" />
          </span>
          <bdi className="wrap-anywhere">{person.id === userId ? 'You' : person.name || person.email}</bdi>
        </>
      ) : !current ? (
        <span className="text-muted-foreground">
          <span aria-hidden>—</span>
          <span className="sr-only">Unassigned</span>
        </span>
      ) : (
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <UserRoundSearch aria-hidden className="hidden size-4 shrink-0 @5xl:block" />
          Unassigned
        </span>
      )}
    </span>
  );
}

const actionLabels: Partial<Record<DocumentStatus, string>> = {
  [DocumentStatus.PENDING_TRANSLATION]: 'Translate',
  [DocumentStatus.IN_PROGRESS]: 'Continue',
  [DocumentStatus.PENDING_REVIEW]: 'Review',
};

function Stage({ item, mine, waiting }: { item: WorkItem; mine: boolean; waiting: boolean }) {
  const config = DOCUMENT_STATUS_CONFIGS[item.status];
  const Icon = waiting ? Hourglass : item.status === DocumentStatus.PENDING_TRANSLATION ? CircleDashed : config.icon;
  return (
    <span className="flex flex-col items-start gap-0.5">
      <Badge variant="secondary" className="h-auto min-h-6 rounded-sm">
        <Icon aria-hidden className={waiting ? 'text-hue-violet' : config.color.textClass} data-icon="inline-start" />
        {waiting ? 'Waiting' : mine ? actionLabels[item.status] : config.name}
      </Badge>
      {waiting && <span className="text-xs text-muted-foreground">{config.name}</span>}
    </span>
  );
}

const columns =
  'grid-cols-[minmax(0,1fr)_auto] @xl:grid-cols-[minmax(0,1fr)_7rem_var(--row-action,1rem)] @3xl:grid-cols-[minmax(0,2fr)_minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1fr)_7rem_6.75rem_var(--row-action,1rem)]';
const pageSize = 6;

interface ListProps {
  assignments?: AssignmentControls;
  items: WorkItem[];
  userId: string;
  scope: WorkScope;
  now: number;
}

export function WorkList({ items, userId, scope, now, assignments }: ListProps) {
  const [page, setPage] = useState(0);
  const firstRow = useRef<HTMLAnchorElement>(null);
  const last = Math.ceil(items.length / pageSize) - 1;
  const current = Math.min(page, last);
  const start = current * pageSize;
  const end = Math.min(start + pageSize, items.length);

  function changePage(next: number) {
    setPage(next);
    // On small screens the next page would otherwise open at its last row.
    requestAnimationFrame(() => {
      firstRow.current?.focus({ preventScroll: true });
      firstRow.current?.scrollIntoView({ block: 'nearest' });
    });
  }

  return (
    <div
      className={cn(
        assignments?.teams.size && '[--row-action:5.5rem] @3xl:[--row-action:2.25rem] @5xl:[--row-action:5.5rem]',
      )}
    >
      <div
        aria-hidden
        className={cn(
          'hidden items-center gap-3 bg-muted/30 px-4 py-2.5 text-xs font-medium text-muted-foreground @3xl:grid',
          columns,
        )}
      >
        <span>Document</span>
        <span>Language</span>
        <span>Translator</span>
        <span>Reviewer</span>
        <span>{scope === 'deploy' ? 'Updated' : 'Deadline'}</span>
        <span>{scope === 'mine' ? 'Next step' : 'Status'}</span>
        {!!assignments?.teams.size && <span className="hidden text-center @5xl:block">Assignment</span>}
      </div>
      <ul className="divide-y">
        {items.slice(start, end).map((item, index) => {
          const { project, document, language } = item;
          const team = assignments?.teams.get(language.id);
          const type = document.type && getDocumentTypeConfig(document.type);
          const TypeIcon = type?.icon ?? FileText;
          const waiting = scope === 'mine' && item.owner?.id !== userId;
          const reviewing = item.status === DocumentStatus.PENDING_REVIEW;
          const url = buildDocumentPath({
            projectSlug: project?.slug,
            slug: document.slug,
            documentId: document.id,
            languageCode: language.code,
          });
          return (
            <li key={url} className="relative">
              <Link
                ref={index === 0 ? firstRow : undefined}
                href={url}
                prefetch={false}
                className={cn(
                  'group grid scroll-mt-16 items-center gap-x-3 gap-y-2 px-3 py-3 text-sm transition-colors duration-100 hover:bg-muted/40 @max-3xl:text-xs @sm:px-4',
                  columns,
                )}
              >
                <span
                  className={cn(
                    'col-span-full flex min-w-0 items-center gap-3 @xl:col-span-1',
                    team && '@max-xl:pe-24',
                  )}
                >
                  <TypeIcon
                    aria-hidden
                    strokeWidth={1.5}
                    className={cn('hidden size-5 shrink-0 @5xl:block', type?.color.textClass)}
                  />
                  <span className="flex min-w-0 flex-col gap-0.5 wrap-anywhere">
                    <bdi className="text-sm font-medium group-hover:underline group-hover:underline-offset-4">
                      {document.title}
                    </bdi>
                    <span className="text-xs text-muted-foreground">
                      {[project?.name, type?.name].filter(Boolean).join(' · ')}
                      <span className="@3xl:hidden">
                        {project || type ? ' · ' : ''}
                        <bdi>{language.name}</bdi>
                      </span>
                    </span>
                  </span>
                  {!team && (
                    <ChevronRight
                      aria-hidden
                      className="ms-auto size-4 shrink-0 text-muted-foreground @xl:hidden rtl:rotate-180"
                    />
                  )}
                </span>
                <span className="hidden wrap-anywhere @3xl:block">
                  <bdi>{language.name}</bdi>
                </span>
                <span className="col-span-full flex flex-wrap gap-x-4 gap-y-1 @sm:grid @sm:grid-cols-2 @xl:col-span-1 @xl:row-start-2 @3xl:contents">
                  <Person
                    person={item.translator}
                    role="Translator"
                    userId={userId}
                    current={!reviewing && scope !== 'deploy'}
                  />
                  <Person person={item.reviewer} role="Reviewer" userId={userId} current={reviewing} />
                </span>
                <span className="col-start-2 row-start-2 @xl:row-start-1 @3xl:col-auto @3xl:row-auto">
                  {scope === 'deploy' ? (
                    <span>
                      <span className="@3xl:sr-only">Updated </span>
                      {longDate.format(item.updatedAt)}
                    </span>
                  ) : (
                    <Deadline item={item} now={now} />
                  )}
                </span>
                <span className="col-start-1 row-start-2 @xl:col-start-2 @3xl:col-auto @3xl:row-auto">
                  <Stage item={item} mine={scope === 'mine'} waiting={waiting} />
                </span>
                {!team && (
                  <ChevronRight
                    aria-hidden
                    className="hidden size-4 text-muted-foreground @xl:col-start-3 @xl:row-start-1 @xl:block @3xl:col-auto @3xl:row-auto rtl:rotate-180"
                  />
                )}
              </Link>
              {team && assignments && <AssignmentDialog item={item} team={team} controls={assignments} />}
            </li>
          );
        })}
      </ul>
      {last > 0 && (
        <div className="flex items-center justify-between gap-2 border-t px-3 py-2 @sm:px-4">
          <span className="text-sm text-muted-foreground tabular-nums" role="status">
            {start + 1}–{end} of {items.length}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Previous page"
              disabled={current === 0}
              onClick={() => changePage(current - 1)}
            >
              <ChevronLeft className="rtl:rotate-180" />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Next page"
              disabled={current === last}
              onClick={() => changePage(current + 1)}
            >
              <ChevronRight className="rtl:rotate-180" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
