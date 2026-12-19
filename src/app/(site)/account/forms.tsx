"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/ui/submit-button";
import { Card } from "@/components/ui/card";
import { Field, FormMessage, Input } from "@/components/ui/form";
import { deleteAccount, updateDisplayName } from "./actions";

export function DisplayNameForm({ value }: { value: string }) {
  const [state, action] = useActionState(updateDisplayName, {});
  return (
    <Card>
      <form action={action} className="space-y-4">
        <h2 className="text-lg font-semibold">Profile</h2>
        <Field label="Display name" htmlFor="display_name">
          <Input id="display_name" name="display_name" defaultValue={value} required maxLength={60} />
        </Field>
        <FormMessage state={state} />
        <SubmitButton>Save</SubmitButton>
      </form>
    </Card>
  );
}

export function DeleteAccountForm() {
  const [state, action] = useActionState(deleteAccount, {});
  return (
    <Card className="border-red-500/30">
      <form action={action} className="space-y-4">
        <h2 className="text-lg font-semibold text-red-600 dark:text-red-400">Danger zone</h2>
        <p className="text-sm text-fg-muted">
          Permanently deletes your account and all of your data in every playground app.
        </p>
        <Field label='Type "DELETE" to confirm' htmlFor="confirm">
          <Input id="confirm" name="confirm" autoComplete="off" />
        </Field>
        <FormMessage state={state} />
        <SubmitButton variant="danger" pendingText="Deleting…">
          Delete my account
        </SubmitButton>
      </form>
    </Card>
  );
}
