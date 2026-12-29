'use client';

import { actionErrorMessage } from '@/lib/action-error';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { completeOnboardingAction } from '@/domain/user/user.actions';
import { capture } from '@/lib/analytics';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { TShirtSize } from '@/generated/prisma/enums';
import { toast } from 'sonner';

const T_SHIRT_SIZES = Object.values(TShirtSize);

interface OnboardingProfileClientProps {
  userName: string;
}

export default function OnboardingProfileClient({ userName }: OnboardingProfileClientProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState(userName);
  const [streetAddress, setStreetAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [zipCode, setZipCode] = useState('');
  const [country, setCountry] = useState('');
  const [tShirtSize, setTShirtSize] = useState<string>('');
  const [exodus90AppId, setExodus90AppId] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      toast.error('Full name is required');
      return;
    }

    setLoading(true);
    try {
      await completeOnboardingAction({
        name: name.trim(),
        streetAddress: streetAddress.trim() || null,
        city: city.trim() || null,
        state: state.trim() || null,
        zipCode: zipCode.trim() || null,
        country: country.trim() || null,
        tShirtSize: tShirtSize || null,
        exodus90AppId: exodus90AppId.trim() || null,
      });
      capture('onboarding_completed', {
        has_address: Boolean(streetAddress.trim() || city.trim() || country.trim()),
        has_tshirt_size: Boolean(tShirtSize),
        has_exodus90_id: Boolean(exodus90AppId.trim()),
      });
      router.push('/dashboard');
    } catch (error: any) {
      toast.error(actionErrorMessage(error, 'Failed to save profile'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-muted/40 flex items-center justify-center p-4">
      <Card className="w-full max-w-lg p-6">
        <div className="mb-6">
          <h1 className="text-2xl font-bold mb-2">Complete Your Profile</h1>
          <p className="text-muted-foreground">
            Please fill in your details to get started. You can update these later from your profile page.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="onboarding-name">
              Full Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="onboarding-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="Full name"
            />
          </div>

          <div>
            <Label htmlFor="onboarding-street">Street Address</Label>
            <Input
              id="onboarding-street"
              value={streetAddress}
              onChange={(e) => setStreetAddress(e.target.value)}
              placeholder="Street address"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="onboarding-city">City</Label>
              <Input
                id="onboarding-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
              />
            </div>
            <div>
              <Label htmlFor="onboarding-state">State / Province</Label>
              <Input
                id="onboarding-state"
                value={state}
                onChange={(e) => setState(e.target.value)}
                placeholder="State or province"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="onboarding-zip">Zip / Postal Code</Label>
              <Input
                id="onboarding-zip"
                value={zipCode}
                onChange={(e) => setZipCode(e.target.value)}
                placeholder="Zip code"
              />
            </div>
            <div>
              <Label htmlFor="onboarding-country">Country</Label>
              <Input
                id="onboarding-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="Country"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="onboarding-tshirt">T-Shirt Size</Label>
            <Select
              value={tShirtSize || null}
              onValueChange={(v) => setTShirtSize(v ?? '')}
              items={Object.fromEntries(T_SHIRT_SIZES.map((size) => [size, size]))}
            >
              <SelectTrigger id="onboarding-tshirt">
                <SelectValue placeholder="Select size" />
              </SelectTrigger>
              <SelectContent>
                {T_SHIRT_SIZES.map((size) => (
                  <SelectItem key={size} value={size}>
                    {size}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="onboarding-exodus90">Exodus90 App ID</Label>
            <Input
              id="onboarding-exodus90"
              value={exodus90AppId}
              onChange={(e) => setExodus90AppId(e.target.value)}
              placeholder="Your Exodus90 app ID"
            />
            <p className="text-xs text-muted-foreground mt-1">
              You can find this in the My Account section of the Me page in the Exodus90 app.
            </p>
          </div>

          <div className="pt-2">
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Saving...' : 'Continue to Dashboard'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
