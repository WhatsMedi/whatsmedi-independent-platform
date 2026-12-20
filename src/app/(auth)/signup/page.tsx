"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { loginDestination } from '@/lib/auth/login-destination';
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import { signupConfirmationUrl } from '@/lib/auth/signup-confirmation';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { MessageSquare, CheckCircle, UsersRound } from "lucide-react";
import { FoundingProviderOffer } from "@/whatsmedi/website/founding-provider-offer";
import {
  publicProviderEntryFromValues,
  publicProviderLoginHref,
  savePublicProviderEntry,
} from '@/whatsmedi/provider-experience/public-provider-entry';

type SignupRole = 'seeker' | 'provider' | 'developer';
const signupRoles: ReadonlyArray<{ id: SignupRole; title: string; description: string; next: string }> = [
  { id: 'seeker', title: 'Public Seeker', description: 'Explore your own health and family-care pathways.', next: '/early-access/seeker' },
  { id: 'provider', title: 'Healthcare Provider', description: 'Register interest in a verified provider workspace.', next: '/early-access/provider_organization' },
  { id: 'developer', title: 'Developer / Integration Partner', description: 'Register interest in governed sandbox integrations.', next: '/early-access/developer_partner' },
];

// `useSearchParams` opts the component out of static prerendering
// unless wrapped in Suspense — same pattern as /login.
export default function SignupPage() {
  return (
    <Suspense fallback={null}>
      <SignupPageInner />
    </Suspense>
  );
}

function SignupPageInner() {
  const searchParams = useSearchParams();
  // When the user lands here from `/join/<token>` we carry the
  // invite token in the query so it survives the signup → email
  // verification → redirect round-trip. `emailRedirectTo` below
  // points back at /join/<token> so the user lands on the redeem
  // step after verifying instead of being dropped on /dashboard.
  const inviteToken = searchParams.get("invite");
  const publicProviderEntry = publicProviderEntryFromValues({
    providerType: searchParams.get('providerType'),
    source: searchParams.get('source'),
  });
  const requestedRole = searchParams.get('role');
  const initialRole = signupRoles.some((item) => item.id === requestedRole)
    ? (requestedRole as SignupRole)
    : 'seeker';
  const loginHref = inviteToken
    ? `/login?invite=${encodeURIComponent(inviteToken)}`
    : searchParams.get('next')
      ? '/login?next=' + encodeURIComponent(loginDestination(searchParams.get('next'), null))
      : publicProviderLoginHref(publicProviderEntry);
  const t = useTranslations("SignupPage");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [role, setRole] = useState<SignupRole>(initialRole);
  const supabase = createClient();

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // A public category is a convenience-only UI preference. The server
    // remains authoritative for identity, tenancy, credentials, and approval.
    if (publicProviderEntry) savePublicProviderEntry(publicProviderEntry);

    if (password !== confirmPassword) {
      setError(t("passwordsMismatch"));
      return;
    }

    if (password.length < 6) {
      setError(t("passwordTooShort"));
      return;
    }

    setLoading(true);

    // If we have an invite token, point Supabase's verification
    // email back at the join page so the user can accept after
    // verifying. Without a token, Supabase uses its default
    // redirect (the app root).
    const emailRedirectTo = signupConfirmationUrl(
      window.location.origin,
      searchParams.get('next') ?? (role === 'provider' ? '/provider' : role === 'developer' ? '/ai-platform' : null),
      inviteToken,
    );

    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
        },
        ...(emailRedirectTo ? { emailRedirectTo } : {}),
      },
    });

    if (error) {
      setError(error.message);
      setLoading(false);
      return;
    }

    setSuccess(true);
    setLoading(false);
  };

  if (success) {
    const selectedRole = signupRoles.find((item) => item.id === role) ?? signupRoles[0];
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <Card className="w-full max-w-md border-border bg-card">
          <CardHeader className="items-center text-center">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
              <CheckCircle className="h-6 w-6 text-primary" />
            </div>
            <CardTitle className="text-xl text-foreground">
              {t("checkEmailTitle")}
            </CardTitle>
            <CardDescription className="text-muted-foreground">
              {t.rich("checkEmailDesc", {
                email,
                strong: (chunks) => (
                  <span className="text-foreground">{chunks}</span>
                ),
              })}
            </CardDescription>
            <p className="mt-4 text-sm text-muted-foreground">
              Next step for <strong className="text-foreground">{selectedRole.title}</strong>: confirm your interest through the existing, fail-closed Early Access path.
            </p>
            <Link href={selectedRole.next} className="mt-2 inline-flex rounded-xl bg-slate-950 px-4 py-2 text-sm font-semibold text-white">
              Continue to role-specific Early Access
            </Link>
          </CardHeader>
          <CardContent>
            <Link href={loginHref}>
              <Button
                variant="outline"
                className="w-full border-border text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {t("backToSignIn")}
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="w-full max-w-md border-border bg-card">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
            {inviteToken ? (
              <UsersRound className="h-6 w-6 text-primary" />
            ) : (
              <MessageSquare className="h-6 w-6 text-primary" />
            )}
          </div>
          <CardTitle className="text-xl text-foreground">
            {inviteToken ? t("titleJoin") : t("title")}
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            {inviteToken ? t("descJoin") : t("desc")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSignup} className="flex flex-col gap-4">
            {error && (
              <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
                {error}
              </div>
            )}

            <fieldset className="grid gap-2">
              <legend className="text-sm font-medium text-muted-foreground">Choose your WhatsMedi entry</legend>
              <p className="text-xs leading-5 text-muted-foreground">This selection describes your onboarding intent only. Server-side identity, role, tenant and membership checks remain authoritative.</p>
              <div className="grid gap-2 sm:grid-cols-3">
                {signupRoles.map((item) => (
                  <label key={item.id} className={`cursor-pointer rounded-xl border p-3 text-left transition-colors ${role === item.id ? 'border-teal-600 bg-teal-50' : 'border-border bg-muted'}`}>
                    <input type="radio" name="signup-role" value={item.id} checked={role === item.id} onChange={() => setRole(item.id)} className="sr-only" />
                    <span className="block text-sm font-semibold text-foreground">{item.title}</span>
                    <span className="mt-1 block text-xs leading-5 text-muted-foreground">{item.description}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            {role === 'provider' && <FoundingProviderOffer compact />}

            <div className="flex flex-col gap-2">
              <Label htmlFor="fullName" className="text-muted-foreground">
                {t("fullNameLabel")}
              </Label>
              <Input
                id="fullName"
                type="text"
                placeholder={t("fullNamePlaceholder")}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="border-border bg-muted text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-primary/20"
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="email" className="text-muted-foreground">
                {t("emailLabel")}
              </Label>
              <Input
                id="email"
                type="email"
                placeholder={t("emailPlaceholder")}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="border-border bg-muted text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-primary/20"
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="password" className="text-muted-foreground">
                {t("passwordLabel")}
              </Label>
              <Input
                id="password"
                type="password"
                placeholder={t("passwordPlaceholder")}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="border-border bg-muted text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-primary/20"
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="confirmPassword" className="text-muted-foreground">
                {t("confirmPasswordLabel")}
              </Label>
              <Input
                id="confirmPassword"
                type="password"
                placeholder={t("confirmPasswordPlaceholder")}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="border-border bg-muted text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-primary/20"
              />
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="mt-2 h-10 w-full bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              {loading ? t("creating") : t("submit")}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            {t("haveAccount")}{" "}
            <Link
              href={loginHref}
              onClick={() => {
                if (publicProviderEntry) savePublicProviderEntry(publicProviderEntry);
              }}
              className="font-medium text-foreground underline decoration-current underline-offset-4 hover:text-primary"
            >
              {t("signIn")}
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
