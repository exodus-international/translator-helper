'use client';

import { actionErrorMessage } from '@/lib/action-error';
import { throwIfRefused } from '@/lib/action-refusal';
import { Logo } from '@/components/logo';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { capture } from '@/lib/analytics';
import { registerWithInviteAction } from '@/domain/invitation/invitation.actions';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

type ValidationResult =
  | { valid: true; inviterName: string }
  | { valid: false; reason: string };

interface RegisterClientProps {
  token: string;
  validation: ValidationResult;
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
