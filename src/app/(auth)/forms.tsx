"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field, FormMessage, Input } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { Card } from "@/components/ui/card";
import { requestPasswordReset, signIn, signUp, updatePassword } from "./actions";
import type { ActionState } from "@/lib/types";

const initial: ActionState = {};

function withNext(path: string, next?: string) {
  return next ? `${path}?next=${encodeURIComponent(next)}` : path;
}

export function LoginForm({ next, notice }: { next?: string; notice?: string }) {
  const [state, action] = useActionState(signIn, initial);
  return (
    <Card className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold">Sign in</h1>
        <p className="text-sm text-fg-muted">One account for every playground app.</p>
      </div>
      {notice ? <FormMessage state={{ message: notice }} /> : null}
      <form action={action} className="space-y-4">
        <input type="hidden" name="next" value={next ?? "/"} />
        <Field label="Email" htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label="Password" htmlFor="password">
          <Input id="password" name="password" type="password" autoComplete="current-password" required />
        </Field>
        <FormMessage state={state} />
        <SubmitButton className="w-full" pendingText="Signing in…">
          Sign in
        </SubmitButton>
      </form>
      <div className="flex justify-between text-sm">
        <Link href="/forgot-password" className="text-fg-muted hover:underline">
          Forgot password?
        </Link>
        <Link href={withNext("/signup", next)} className="text-accent hover:underline">
          Create account
        </Link>
      </div>
    </Card>
  );
}

export function SignupForm({ next }: { next?: string }) {
  const [state, action] = useActionState(signUp, initial);
  return (
    <Card className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold">Create an account</h1>
        <p className="text-sm text-fg-muted">Use it to sign in to any playground app.</p>
      </div>
      {state.ok ? (
        <FormMessage state={state} />
      ) : (
        <form action={action} className="space-y-4">
          <input type="hidden" name="next" value={next ?? "/playground"} />
          <Field label="Display name" htmlFor="display_name">
            <Input id="display_name" name="display_name" autoComplete="nickname" required maxLength={60} />
          </Field>
          <Field label="Email" htmlFor="email">
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </Field>
          <Field label="Password" htmlFor="password" hint="At least 8 characters.">
            <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
          </Field>
          <FormMessage state={state} />
          <SubmitButton className="w-full" pendingText="Creating account…">
            Create account
          </SubmitButton>
        </form>
      )}
      <p className="text-center text-sm text-fg-muted">
        Already have an account?{" "}
        <Link href={withNext("/login", next)} className="text-accent hover:underline">
          Sign in
        </Link>
      </p>
    </Card>
  );
}

export function ForgotPasswordForm() {
  const [state, action] = useActionState(requestPasswordReset, initial);
  return (
    <Card className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold">Reset your password</h1>
        <p className="text-sm text-fg-muted">We&apos;ll email you a link to set a new one.</p>
      </div>
      <form action={action} className="space-y-4">
        <Field label="Email" htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </Field>
        <FormMessage state={state} />
        <SubmitButton className="w-full" pendingText="Sending…">
          Send reset link
        </SubmitButton>
      </form>
      <Link href="/login" className="block text-center text-sm text-fg-muted hover:underline">
        Back to sign in
      </Link>
    </Card>
  );
}

export function UpdatePasswordForm({ title = "Set a new password" }: { title?: string }) {
  const [state, action] = useActionState(updatePassword, initial);
  return (
    <Card className="space-y-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      <form action={action} className="space-y-4">
        <Field label="New password" htmlFor="password" hint="At least 8 characters.">
          <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
        </Field>
        <Field label="Confirm password" htmlFor="confirm">
          <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={8} />
        </Field>
        <FormMessage state={state} />
        <SubmitButton pendingText="Updating…">Update password</SubmitButton>
      </form>
    </Card>
  );
}
