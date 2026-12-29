import type { VersionAssignment } from '@/domain/document-version/document-version.repository';
import { effectiveDueAt } from '@/domain/notification/notification.deadlines';
import type { getTeamProjectsForUser } from '@/domain/source-project/source-project.repository';
import type { listDashboardTeams } from '@/domain/user-language/user-language.repository';
import { DocumentStatus } from '@/generated/prisma/enums';

type Project = Awaited<ReturnType<typeof getTeamProjectsForUser>>[number];
type Document = Pick<VersionAssignment['document'], 'id' | 'slug' | 'title' | 'type' | 'deadline'>;
type Language = VersionAssignment['language'];
type Version = Pick<VersionAssignment, 'status' | 'user' | 'reviewer' | 'deadline' | 'reviewDeadline' | 'updatedAt'>;

export type WorkScope = 'mine' | 'team' | 'deploy';
export type WorkFilter = 'all' | 'translate' | 'review' | 'waiting' | 'unassigned';

export function workItem(
  document: Document,
  project: Pick<Project, 'id' | 'name' | 'slug'> | null,
  language: Language,
  version?: Version,
) {
  const status = version?.status ?? DocumentStatus.PENDING_TRANSLATION;
  const reviewing = status === DocumentStatus.PENDING_REVIEW;
  const translator = version?.user ?? null;
  const reviewer = version?.reviewer ?? null;
  const deadline = (reviewing ? version?.reviewDeadline : null) ?? version?.deadline ?? document.deadline;

  return {
    document,
    project,
    language,
    status,
    translator,
    reviewer,
    translationDeadline: version?.deadline ?? null,
    reviewDeadline: version?.reviewDeadline ?? null,
    owner: reviewing ? reviewer : translator,
    deadline,
    dueAt: deadline ? effectiveDueAt(deadline).getTime() : null,
    updatedAt: version?.updatedAt.getTime() ?? 0,
  };
}

export type WorkItem = ReturnType<typeof workItem>;
export type AssignmentTeam = Awaited<ReturnType<typeof listDashboardTeams>>[number];
export interface AssignmentControls {
  teams: Map<string, AssignmentTeam>;
  onSaved: (item: WorkItem) => void;
  reload: () => void;
}

/** Keep the deploy query's most-recently-approved order. */
export function assignmentItem(version: VersionAssignment): WorkItem {
  const { id, slug, title, type, deadline, sourceProject } = version.document;
  return workItem({ id, slug, title, type, deadline }, sourceProject, version.language, version);
}

/** Match the language overview: every document is expected in every project language. */
export function buildTeamWork(projects: Project[]) {
  const team: WorkItem[] = [];
  for (const { documents, translationProjects, ...project } of projects) {
    for (const { versions, ...document } of documents) {
      const byLanguage = new Map(versions.map((v) => [v.languageId, v]));
      for (const { language } of translationProjects) {
        const version = byLanguage.get(language.id);
        if (version?.status === DocumentStatus.DEPLOYED || version?.status === DocumentStatus.APPROVED) continue;
        team.push(workItem(document, project, language, version));
      }
    }
  }
  return sortWork(team);
}

const titleOrder = new Intl.Collator('en', { numeric: true });

export function sortWork(items: WorkItem[], personalUserId?: string) {
  return items.slice().sort((a, b) => {
    // Surface my next steps before handoffs, even when someone else's deadline is earlier.
    if (personalUserId) {
      const priority = Number(b.owner?.id === personalUserId) - Number(a.owner?.id === personalUserId);
      if (priority) return priority;
    }
    return (
      (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity) ||
      b.updatedAt - a.updatedAt ||
      titleOrder.compare(a.document.title, b.document.title) ||
      a.language.code.localeCompare(b.language.code, 'en')
    );
  });
}

export function matchesFilter(item: WorkItem, filter: WorkFilter, personalUserId?: string) {
  const waiting = personalUserId !== undefined && item.owner?.id !== personalUserId;
  switch (filter) {
    case 'all':
      return true;
    case 'waiting':
      return waiting;
    case 'unassigned':
      return !item.owner;
    case 'review':
      return !waiting && item.status === DocumentStatus.PENDING_REVIEW;
    case 'translate':
      return (
        !waiting && (item.status === DocumentStatus.PENDING_TRANSLATION || item.status === DocumentStatus.IN_PROGRESS)
      );
  }
}

export function matchesSearch(item: WorkItem, query: string) {
  return [item.document.title, item.project?.name, item.language.name, item.translator?.name, item.reviewer?.name].some(
    (value) => value?.toLowerCase().includes(query),
  );
}
