import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "Accept invite" };

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const user = await requireUser(`/invite/${token}`);

  const supabase = await createClient();
  const { data: slug, error } = await supabase.rpc("accept_project_invite", { p_token: token });

  if (!error && slug) redirect(`/playground/${slug}`);

  return (
    <Card className="mx-auto max-w-md space-y-3 text-center">
      <h1 className="text-xl font-semibold">Couldn&apos;t accept invite</h1>
      <p className="text-sm text-fg-muted">{error?.message ?? "Unknown error"}</p>
      <p className="text-xs text-fg-muted">Signed in as {user.email}</p>
      <Link href="/playground" className="text-sm text-accent hover:underline">
        Back to playground
      </Link>
    </Card>
  );
}
