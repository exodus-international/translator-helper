'use server';

import crypto from 'node:crypto';
import { auth } from '@/lib/auth';
import { RefusedError } from '@/lib/action-refusal';
import { returnRefusals } from '@/lib/return-refusals';
import { authorize } from '@/lib/authorize';
import { parseInput } from '@/lib/validation';
import {
  createInvitation,
  findInvitationByToken,
  incrementUsedCount,
  listInvitations,
  revokeInvitation,
  rollbackInvitationUse,
} from './invitation.repository';
import { setUserLanguages } from '@/domain/user-language/user-language.repository';
import { createInvitationSchema, registerWithInviteSchema } from './invitation.types';
import { validateInvitationToken } from './invitation.validation';

const DEFAULT_EXPIRY_DAYS = 30;

export async function createInvitationAction(input: unknown) {
  return returnRefusals('createInvitationAction', async () => {
    const { user } = await authorize('admin');
    const parsed = parseInput(createInvitationSchema, input);

    const token = crypto.randomUUID();
    const expiresAt = parsed.expiresAt ?? new Date(Date.now() + DEFAULT_EXPIRY_DAYS * 24 * 60 * 60 * 1000);

    const invitation = await createInvitation(
      token,
      parsed.maxUses,
      expiresAt,
      user.id,
      parsed.role,
      parsed.languageIds,
    );

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const inviteUrl = `${baseUrl}/register/${invitation.token}`;

    return { ...invitation, inviteUrl };
  });
}

export async function listInvitationsAction() {
  await authorize('admin');
  return listInvitations();
}

export async function revokeInvitationAction(id: string) {
  await authorize('admin');
  return revokeInvitation(id);
}

export async function validateInvitationTokenAction(
  token: string,
): Promise<{ valid: true; inviterName: string } | { valid: false; reason: string }> {
  const invitation = await findInvitationByToken(token);
  const result = validateInvitationToken(invitation);

  if (!result.valid) {
    return result;
  }

  return {
    valid: true,
    inviterName: invitation!.createdBy.name,
  };
}

export async function registerWithInviteAction(input: unknown) {
  return returnRefusals('registerWithInviteAction', async () => {
    const parsed = registerWithInviteSchema.parse(input);

    // 1. Find and validate the invitation
    const invitation = await findInvitationByToken(parsed.token);
    const validation = validateInvitationToken(invitation);

    if (!validation.valid) {
      throw new RefusedError(validation.reason);
    }

    // 2. Consume atomically FIRST — fails fast if already used
    const consumed = await incrementUsedCount(invitation!.id);
    if (!consumed) {
      throw new RefusedError('Invitation has already been used');
    }

    // 3. Create user — rollback invitation consumption on failure
    try {
      const signUpResult = await auth.api.signUpEmail({
        body: {
          email: parsed.email,
          password: parsed.password,
          name: parsed.name,
        },
      });

      if (!signUpResult?.user) {
        throw new Error('Failed to create account');
      }

      // 4. Auto-assign languages from invitation, in the role stored on it
      const languageIds = invitation!.languages.map((il) => il.language.id);
      if (languageIds.length > 0) {
        await setUserLanguages(signUpResult.user.id, languageIds, invitation!.role);
      }
    } catch (error) {
      await rollbackInvitationUse(invitation!.id);
      throw error;
    }

    return { success: true };
  });
}
