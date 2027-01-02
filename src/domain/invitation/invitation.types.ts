import { z } from 'zod';
import { ProjectRole } from '@/generated/prisma/enums';

/** What a link may hand out. Editor and Language Manager are granted by hand, on the language's team page. */
export const INVITATION_ROLES = [ProjectRole.TRANSLATOR, ProjectRole.REVIEWER] as const;

export type InvitationRole = (typeof INVITATION_ROLES)[number];

/** What the registration page tells someone who is not signed in yet. */
export type InvitationPreview =
  | { valid: true; inviterName: string; role: ProjectRole; languages: string[] }
  | { valid: false; reason: string };

/** How long a link lasts when nobody says. */
export const INVITATION_DEFAULT_DAYS: Record<InvitationRole, number> = { TRANSLATOR: 30, REVIEWER: 21 };

/**
 * Anyone holding a Reviewer link becomes a reviewer, so a leaked or forgotten
 * one has to stop working on its own. Translator links have no maximum.
 */
export const REVIEWER_INVITATION_MAX_DAYS = 21;

export function invitationExpiry(role: InvitationRole, days: number = INVITATION_DEFAULT_DAYS[role]): Date {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

/** Roles are held per language, so a Reviewer link without one would grant nothing. */
export function invitationNeedsLanguage(role: InvitationRole, languageIds: readonly string[] = []): boolean {
  return role === ProjectRole.REVIEWER && languageIds.length === 0;
}

export const createInvitationSchema = z
  .object({
    role: z.enum(INVITATION_ROLES).default(ProjectRole.TRANSLATOR),
    maxUses: z.number().int().min(1).nullable().optional().default(null),
    // Days rather than a date, so the limit is measured on the server's clock
    // and a browser whose clock is off cannot fail it.
    expiresInDays: z.number().int().min(1).optional(),
    languageIds: z.array(z.string().uuid()).optional(),
  })
  .refine(({ role, languageIds }) => !invitationNeedsLanguage(role, languageIds), {
    message: 'A Reviewer invitation needs at least one language.',
  })
  .refine(
    ({ role, expiresInDays }) =>
      role !== ProjectRole.REVIEWER || expiresInDays === undefined || expiresInDays <= REVIEWER_INVITATION_MAX_DAYS,
    { message: `A Reviewer invitation can last at most ${REVIEWER_INVITATION_MAX_DAYS} days.` },
  );

export const registerWithInviteSchema = z.object({
  token: z.string().min(1),
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(8),
});
