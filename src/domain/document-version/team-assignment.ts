import { z } from 'zod';
import prisma from '@/lib/db';
import { Prisma } from '@/generated/prisma/client';
import { userBrief } from '../user/user.select';
import { REVIEWER_ELIGIBLE_ROLES } from '../user-language/user-language.repository';

const date = z.iso
  .date()
  .transform((value) => new Date(value))
  .nullish();
export const teamAssignmentSchema = z
  .strictObject({
    documentId: z.uuid(),
    languageId: z.uuid(),
    expectedUpdatedAt: z.number().int().nullable(),
    userId: z.string().min(1).nullish(),
    reviewerId: z.string().min(1).nullish(),
    deadline: date,
    reviewDeadline: date,
  })
  .refine(
    (input) =>
      [input.userId, input.reviewerId, input.deadline, input.reviewDeadline].some((value) => value !== undefined),
    'Choose a person or change a deadline.',
  );

const conflict = { error: 'This assignment has changed. Reload the team and try again.' } as const;
const select = {
  id: true,
  user: userBrief,
  reviewer: userBrief,
  status: true,
  updatedAt: true,
  deadline: true,
  reviewDeadline: true,
};

/** Save both roles in one write. Omitted fields keep their exact values, including timed deadlines. */
export async function saveTeamAssignment(input: z.output<typeof teamAssignmentSchema>, actorId: string) {
  const { documentId, languageId, expectedUpdatedAt, userId, deadline, reviewerId, reviewDeadline } = input;
  try {
    return await prisma.$transaction(async (tx) => {
      const document = await tx.document.findFirst({
        where: {
          id: documentId,
          sourceProject: {
            status: 'ACTIVE',
            translationProjects: { some: { languageId, language: { isSource: false } } },
          },
        },
        select: {
          versions: {
            where: { languageId },
            select: {
              id: true,
              status: true,
              updatedAt: true,
              userId: true,
              reviewerId: true,
              deadline: true,
              reviewDeadline: true,
            },
          },
        },
      });
      const previous = document?.versions[0];
      if (
        !document ||
        previous?.status === 'APPROVED' ||
        previous?.status === 'DEPLOYED' ||
        (previous?.updatedAt.getTime() ?? null) !== expectedUpdatedAt
      )
        return conflict;

      const ids = [userId, reviewerId].filter((id): id is string => !!id);
      if (ids.length) {
        const members = await tx.userLanguage.findMany({
          where: { languageId, userId: { in: ids }, user: { banned: false } },
          select: { userId: true, role: true },
        });
        if (userId && !members.some((member) => member.userId === userId)) {
          return { error: 'Choose a translator from this language team.' } as const;
        }
        if (
          reviewerId &&
          !members.some((member) => member.userId === reviewerId && REVIEWER_ELIGIBLE_ROLES.includes(member.role))
        ) {
          return { error: 'Choose an eligible reviewer from this language team.' } as const;
        }
      }
      if (reviewDeadline && !(reviewerId === undefined ? previous?.reviewerId : reviewerId)) {
        return { error: 'Choose a reviewer before setting a review deadline.' } as const;
      }

      const data = {
        userId,
        deadline,
        reviewerId,
        reviewDeadline: reviewerId === null ? null : reviewDeadline,
        ...(userId !== undefined && { assignedById: actorId, assignedAt: new Date() }),
      };
      // Check updatedAt again in the write. A simultaneous initial assignment
      // hits the document/language unique key instead of replacing its owner.
      const version = previous
        ? await tx.documentVersion.update({
            where: { id: previous.id, updatedAt: previous.updatedAt },
            data,
            select,
          })
        : await tx.documentVersion.create({
            data: { documentId, languageId, content: '', ...data },
            select,
          });
      return { version, previous };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2025'].includes(error.code))
      return conflict;
    throw error;
  }
}
