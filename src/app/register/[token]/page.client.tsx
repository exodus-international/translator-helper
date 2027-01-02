'use client';

import { actionErrorMessage } from '@/lib/action-error';
import { throwIfRefused } from '@/lib/action-refusal';
import { Logo } from '@/components/logo';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { capture } from '@/lib/analytics';
import { PROJECT_ROLE_LABELS } from '@/constants/project-role';
import { registerWithInviteAction } from '@/domain/invitation/invitation.actions';
import type { InvitationPreview } from '@/domain/invitation/invitation.types';
import type { ProjectRole } from '@/generated/prisma/enums';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

/** The stored role can be any project role, though a link only ever grants the first two. */
const ROLE_DESCRIPTIONS: Record<ProjectRole, string> = {
  TRANSLATOR: 'You will translate documents and send them for review.',
  REVIEWER: 'You will check translations, suggest changes and approve the ones that are ready.',
  EDITOR: 'You will translate and review documents.',
  PROJECT_MANAGER: 'You will manage the team and its translations.',
};

const languageList = new Intl.ListFormat('en', { type: 'conjunction' });

interface RegisterClientProps {
  token: string;
  validation: InvitationPreview;
}

export default function RegisterClient({ token, validation }: RegisterClientProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  if (!validation.valid) {
    return (
      <div className="min-h-screen bg-muted/50 flex items-center justify-center p-4">
        <Card className="w-full max-w-md p-6 text-center">
          <Logo size={48} className="mx-auto mb-2 block" />
          <h1 className="text-2xl font-bold mb-2">Invalid Invitation</h1>
          <p className="text-muted-foreground mb-4">{validation.reason}</p>
          <p className="text-sm text-muted-foreground mb-4">
            Please contact your administrator for a new invitation link.
          </p>
          <Link href="/login">
            <Button variant="outline">Go to Login</Button>
          </Link>
        </Card>
      </div>
    );
  }

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      throwIfRefused(await registerWithInviteAction({ token, name, email, password }));
      capture('user_registered', { via: 'invite' });
      router.push('/onboarding/profile');
    } catch (error: any) {
      console.error('Register error:', error);
      toast.error(actionErrorMessage(error, 'Failed to register'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-muted/50 flex items-center justify-center p-4">
      <Card className="w-full max-w-md p-4">
        <div className="text-center mb-4">
          <Logo size={48} className="mx-auto mb-2 block" />
          <h1 className="text-2xl font-bold">Translation Helper</h1>
          <p className="text-muted-foreground">
            You were invited by {validation.inviterName}
          </p>
        </div>

        <div className="bg-muted/50 mb-4 rounded-lg border px-3 py-2.5 text-center text-sm">
          <p>
            You are joining as a <strong>{PROJECT_ROLE_LABELS[validation.role]}</strong>
            {validation.languages.length > 0 && <> for {languageList.format(validation.languages)}</>}.
          </p>
          <p className="text-muted-foreground mt-1">{ROLE_DESCRIPTIONS[validation.role]}</p>
          {validation.languages.length === 0 && (
            <p className="text-muted-foreground mt-1">An administrator will assign your languages.</p>
          )}
        </div>

        <form onSubmit={handleRegister} className="space-y-4">
          <div>
            <Label htmlFor="register-name">Full Name</Label>
            <Input
              id="register-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="Full name"
            />
          </div>
          <div>
            <Label htmlFor="register-email">Email</Label>
            <Input
              id="register-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="your@email.com"
            />
          </div>
          <div>
            <Label htmlFor="register-password">Password</Label>
            <Input
              id="register-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              placeholder="••••••••"
              minLength={8}
            />
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Creating account...' : 'Create Account'}
          </Button>
        </form>

        <p className="text-center text-sm text-muted-foreground mt-4">
          Already have an account?{' '}
          <Link href="/login" className="text-primary underline-offset-4 hover:underline">
            Login
          </Link>
        </p>
      </Card>
    </div>
  );
}
