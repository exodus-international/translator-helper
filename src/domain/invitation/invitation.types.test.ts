import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ProjectRole } from '@/generated/prisma/enums';
import { createInvitationSchema, invitationExpiry, registerWithInviteSchema } from './invitation.types';

// ─── createInvitationSchema ─────────────────────────────────

describe('createInvitationSchema', () => {
  it('accepts empty object (all defaults)', () => {
    const result = createInvitationSchema.parse({});
    assert.equal(result.maxUses, null);
    assert.equal(result.expiresInDays, undefined);
  });

  it('accepts explicit maxUses', () => {
    const result = createInvitationSchema.parse({ maxUses: 5 });
    assert.equal(result.maxUses, 5);
  });

  it('accepts null maxUses (unlimited)', () => {
    const result = createInvitationSchema.parse({ maxUses: null });
    assert.equal(result.maxUses, null);
  });

  it('takes the expiry as a whole number of days', () => {
    assert.equal(createInvitationSchema.parse({ expiresInDays: 5 }).expiresInDays, 5);
    assert.throws(() => createInvitationSchema.parse({ expiresInDays: 0 }));
    assert.throws(() => createInvitationSchema.parse({ expiresInDays: 1.5 }));
  });

  it('rejects maxUses of 0', () => {
    assert.throws(() => createInvitationSchema.parse({ maxUses: 0 }));
  });

  it('rejects negative maxUses', () => {
    assert.throws(() => createInvitationSchema.parse({ maxUses: -1 }));
  });

  it('rejects non-integer maxUses', () => {
    assert.throws(() => createInvitationSchema.parse({ maxUses: 1.5 }));
  });

  const languageIds = ['11111111-1111-4111-8111-111111111111'];

  it('grants Translator unless told otherwise, with or without languages', () => {
    assert.equal(createInvitationSchema.parse({}).role, ProjectRole.TRANSLATOR);
    assert.equal(createInvitationSchema.parse({ languageIds }).role, ProjectRole.TRANSLATOR);
  });

  it('accepts Reviewer on a language', () => {
    assert.equal(createInvitationSchema.parse({ role: 'REVIEWER', languageIds }).role, ProjectRole.REVIEWER);
  });

  it('rejects Reviewer without a language', () => {
    assert.throws(() => createInvitationSchema.parse({ role: 'REVIEWER' }), /at least one language/);
    assert.throws(() => createInvitationSchema.parse({ role: 'REVIEWER', languageIds: [] }), /at least one language/);
  });

  it('lets a Reviewer invitation last up to 21 days and no longer', () => {
    const reviewer = { role: 'REVIEWER', languageIds };
    assert.equal(createInvitationSchema.parse({ ...reviewer, expiresInDays: 21 }).expiresInDays, 21);
    assert.throws(() => createInvitationSchema.parse({ ...reviewer, expiresInDays: 22 }), /at most 21 days/);
  });

  it('sets no maximum for a Translator invitation', () => {
    assert.equal(createInvitationSchema.parse({ expiresInDays: 365 }).expiresInDays, 365);
  });

  it('rejects the roles a link may not hand out', () => {
    for (const role of ['EDITOR', 'PROJECT_MANAGER', 'ADMIN']) {
      assert.throws(() => createInvitationSchema.parse({ role, languageIds }));
    }
  });
});

// ─── invitationExpiry ───────────────────────────────────────

describe('invitationExpiry', () => {
  const DAY = 24 * 60 * 60 * 1000;

  it('gives a Reviewer link 21 days and a Translator link 30 when nobody says', (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: 0 });
    assert.equal(invitationExpiry(ProjectRole.REVIEWER).getTime(), 21 * DAY);
    assert.equal(invitationExpiry(ProjectRole.TRANSLATOR).getTime(), 30 * DAY);
  });

  it('uses the number of days asked for', (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: 0 });
    assert.equal(invitationExpiry(ProjectRole.REVIEWER, 3).getTime(), 3 * DAY);
  });
});

// ─── registerWithInviteSchema ───────────────────────────────

describe('registerWithInviteSchema', () => {
  const validInput = {
    token: 'abc-123',
    name: 'Test User',
    email: 'test@example.com',
    password: 'securepassword',
  };

  it('accepts valid input', () => {
    const result = registerWithInviteSchema.parse(validInput);
    assert.equal(result.token, 'abc-123');
    assert.equal(result.email, 'test@example.com');
  });

  it('rejects empty token', () => {
    assert.throws(() => registerWithInviteSchema.parse({ ...validInput, token: '' }));
  });

  it('rejects empty name', () => {
    assert.throws(() => registerWithInviteSchema.parse({ ...validInput, name: '' }));
  });

  it('rejects invalid email', () => {
    assert.throws(() => registerWithInviteSchema.parse({ ...validInput, email: 'not-an-email' }));
  });

  it('rejects password shorter than 8 characters', () => {
    assert.throws(() => registerWithInviteSchema.parse({ ...validInput, password: 'short' }));
  });

  it('accepts password of exactly 8 characters', () => {
    const result = registerWithInviteSchema.parse({ ...validInput, password: '12345678' });
    assert.equal(result.password, '12345678');
  });

  it('rejects missing fields', () => {
    assert.throws(() => registerWithInviteSchema.parse({}));
  });
});
