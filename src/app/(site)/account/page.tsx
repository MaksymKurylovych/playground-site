import type { Metadata } from "next";
import { getProfile, requireUser } from "@/lib/auth/session";
import { UpdatePasswordForm } from "../../(auth)/forms";
import { DeleteAccountForm, DisplayNameForm } from "./forms";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage() {
  await requireUser("/account");
  const profile = await getProfile();

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Account</h1>
        <p className="text-sm text-fg-muted">{profile?.email}</p>
      </div>
      <DisplayNameForm value={profile?.display_name ?? ""} />
      <UpdatePasswordForm title="Change password" />
      <DeleteAccountForm />
    </div>
  );
}
