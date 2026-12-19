"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage, Input } from "@/components/ui/form";
import { addMember, createInvite } from "../../actions";

export function AddMemberForm({ projectId }: { projectId: string }) {
  const [state, action] = useActionState(addMember, {});
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="project_id" value={projectId} />
      <div className="flex gap-2">
        <Input name="email" type="email" placeholder="Email of an existing user" required />
        <SubmitButton variant="secondary" pendingText="Adding…">
          Add member
        </SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

export function InviteForm({ projectId }: { projectId: string }) {
  const [state, action] = useActionState(createInvite, {});
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="project_id" value={projectId} />
      <div className="flex gap-2">
        <Input name="email" type="email" placeholder="friend@example.com" required />
        <SubmitButton variant="secondary" pendingText="Creating…">
          Create invite link
        </SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

export function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      onClick={async () => {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? "Copied!" : "Copy link"}
    </Button>
  );
}
