import { z } from 'zod';
import { ProjectRole } from '@/generated/prisma/enums';

/** What a link may hand out. Editor and Language Manager are granted by hand, on the language's team page. */
export const INVITATION_ROLES = [ProjectRole.TRANSLATOR, ProjectRole.REVIEWER] as const;

export type InvitationRole = (typeof INVITATION_ROLES)[number];

/** Roles are held per language, so a Reviewer link without one would grant nothing. */
export function invitationNeedsLanguage(role: InvitationRole, languageIds: readonly string[] = []): boolean {
  return role === ProjectRole.REVIEWER && languageIds.length === 0;
}

export const createInvitationSchema = z
  .object({
    role: z.enum(INVITATION_ROLES).default(ProjectRole.TRANSLATOR),
    maxUses: z.number().int().min(1).nullable().optional().default(null),
    expiresAt: z.coerce.date().optional(),
    languageIds: z.array(z.string().uuid()).optional(),
  })
  .refine(({ role, languageIds }) => !invitationNeedsLanguage(role, languageIds), {
    message: 'A Reviewer invitation needs at least one language.',
  });

export const registerWithInviteSchema = z.object({
  token: z.string().min(1),
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(8),
});
