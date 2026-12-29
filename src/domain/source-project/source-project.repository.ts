import { userBrief } from '@/domain/user/user.select';
import prisma from '@/lib/db';
import type { Prisma } from '@/generated/prisma/client';
import { DocumentType } from '@/generated/prisma/enums';

export async function listSourceProjects(options?: { includeComplete?: boolean }) {
  return prisma.sourceProject.findMany({
    where: options?.includeComplete
      ? undefined
      : {
          status: 'ACTIVE',
        },
    orderBy: {
      name: 'asc',
    },
    include: {
      _count: {
        select: {
          documents: true,
          translationProjects: true,
        },
      },
    },
  });
}

export const SOURCE_PROJECT_SORTS = ['name', 'createdAt', 'status'] as const;
export type SourceProjectSort = (typeof SOURCE_PROJECT_SORTS)[number];

const sourceProjectListInclude = {
  _count: {
    select: {
      documents: true,
      translationProjects: true,
      standardTranslations: true,
    },
  },
} satisfies Prisma.SourceProjectInclude;

export type SourceProjectListItem = Prisma.SourceProjectGetPayload<{
  include: typeof sourceProjectListInclude;
}>;

function sourceProjectListWhere(filters: {
  search?: string;
  includeComplete?: boolean;
}): Prisma.SourceProjectWhereInput {
  const search = filters.search?.trim();
  return {
    ...(filters.includeComplete ? {} : { status: 'ACTIVE' as const }),
    ...(search && { name: { contains: search, mode: 'insensitive' } }),
  };
}

export async function countSourceProjects(filters: {
  search?: string;
  includeComplete?: boolean;
}): Promise<number> {
  return prisma.sourceProject.count({ where: sourceProjectListWhere(filters) });
}

// Server-side pagination, search, and sorting for the admin projects list
// (issue #51).
export async function listSourceProjectsPaginated(filters: {
  search?: string;
  includeComplete?: boolean;
  sort?: SourceProjectSort;
  order?: 'asc' | 'desc';
  skip?: number;
  take?: number;
}): Promise<SourceProjectListItem[]> {
  const sort: SourceProjectSort =
    filters.sort && SOURCE_PROJECT_SORTS.includes(filters.sort) ? filters.sort : 'name';
  const order = filters.order === 'desc' ? 'desc' : 'asc';
  return prisma.sourceProject.findMany({
    where: sourceProjectListWhere(filters),
    orderBy: [{ [sort]: order } as Prisma.SourceProjectOrderByWithRelationInput, { id: 'asc' }],
    include: sourceProjectListInclude,
    ...(filters.skip !== undefined && { skip: filters.skip }),
    ...(filters.take !== undefined && { take: filters.take }),
  });
}

// A project can be visible through just one of its languages. Scope the
// nested reads as well so other teams' assignments stay out of the result.
function dashboardScope(userId: string, isAdmin: boolean) {
  const language = { isSource: false, ...(!isAdmin && { users: { some: { userId } } }) };
  const where = {
    status: 'ACTIVE',
    ...(!isAdmin && { translationProjects: { some: { language } } }),
  } satisfies Prisma.SourceProjectWhereInput;
  return { where, language };
}

export async function getSourceProjectsForUser(userId: string, isAdmin: boolean) {
  const { where, language } = dashboardScope(userId, isAdmin);
  const projects = await prisma.sourceProject.findMany({
    where,
    orderBy: { name: 'asc' },
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      _count: { select: { documents: true } },
      translationProjects: {
        where: { language },
        orderBy: { language: { name: 'asc' } },
        select: {
          language: {
            select: { id: true, name: true, code: true, users: { select: { userId: true } } },
          },
        },
      },
      documents: {
        where: { versions: { some: { language, status: 'DEPLOYED' } } },
        select: {
          versions: { where: { language, status: 'DEPLOYED' }, select: { languageId: true } },
        },
      },
    },
  });

  // Progress is per document and project language. Ignore versions left
  // behind by a removed translation project, even for an administrator.
  return projects.map(({ _count, translationProjects, documents, ...project }) => {
    const members = new Set<string>();
    const languages = translationProjects.map(({ language: { users, ...language } }) => {
      for (const member of users) members.add(member.userId);
      return { ...language, members: users.length };
    });
    const ids = new Set(languages.map((language) => language.id));
    const deployed = documents.reduce(
      (total, document) => total + document.versions.filter((version) => ids.has(version.languageId)).length,
      0,
    );
    return { ...project, languages, members: members.size, documents: _count.documents, deployed };
  });
}

export type DashboardProject = Awaited<ReturnType<typeof getSourceProjectsForUser>>[number];

/** Only read the assignment details when someone opens the team queue. */
export async function getTeamProjectsForUser(userId: string, isAdmin: boolean) {
  const { where, language } = dashboardScope(userId, isAdmin);
  return prisma.sourceProject.findMany({
    where,
    select: {
      id: true,
      slug: true,
      name: true,
      translationProjects: {
        where: { language },
        select: { language: { select: { id: true, name: true, code: true } } },
      },
      // Start from documents: a language may still need a translation even
      // when no version has been created. Never load the document bodies here.
      documents: {
        select: {
          id: true,
          slug: true,
          title: true,
          type: true,
          deadline: true,
          versions: {
            where: { language },
            select: {
              languageId: true,
              status: true,
              deadline: true,
              reviewDeadline: true,
              updatedAt: true,
              user: userBrief,
              reviewer: userBrief,
            },
          },
        },
      },
    },
  });
}

const sourceProjectDetailInclude = {
  documents: {
    orderBy: {
      title: 'asc',
    },
  },
  translationProjects: {
    include: {
      language: {
        include: {
          _count: {
            select: {
              users: true,
            },
          },
        },
      },
    },
  },
} satisfies Prisma.SourceProjectInclude;

export async function getSourceProjectById(id: string) {
  return prisma.sourceProject.findUnique({
    where: { id },
    include: sourceProjectDetailInclude,
  });
}

/** The readable URL segment, e.g. "advent2025" in /projects/advent2025. */
export async function getSourceProjectBySlug(slug: string) {
  return prisma.sourceProject.findUnique({
    where: { slug },
    include: sourceProjectDetailInclude,
  });
}

export async function createSourceProject(data: {
  name: string;
  description?: string | null;
  slug: string;
  repositoryDirectory?: string | null;
  acronym?: string | null;
}) {
  return prisma.sourceProject.create({
    data,
  });
}

export async function updateSourceProject(
  id: string,
  data: {
    name?: string;
    description?: string | null;
    slug?: string;
    repositoryDirectory?: string | null;
    acronym?: string | null;
    status?: 'ACTIVE' | 'COMPLETE';
    audioDocumentTypes?: DocumentType[];
  },
) {
  return prisma.sourceProject.update({
    where: { id },
    data,
  });
}

export async function deleteSourceProject(id: string) {
  return prisma.sourceProject.delete({
    where: { id },
  });
}
