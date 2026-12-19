import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth/session";
import { Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { Profile } from "@/lib/types";
import { setUserBanned, setUserRole } from "../actions";

export const metadata: Metadata = { title: "Users" };

export default async function AdminUsersPage() {
  const me = await requireAdmin();
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").order("created_at", { ascending: false });
  const users = (data ?? []) as Profile[];

  // Banning needs the service role key (optional).
  const admin = createAdminClient();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Users</h1>
        <p className="text-sm text-fg-muted">
          {users.length} account{users.length === 1 ? "" : "s"}.
          {!admin ? " Set SUPABASE_SERVICE_ROLE_KEY to enable banning." : ""}
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs uppercase tracking-wide text-fg-muted">
            <tr>
              <th className="p-3">User</th>
              <th className="p-3">Joined</th>
              <th className="p-3">Role</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {users.map((u) => {
              const isMe = u.id === me.id;
              const isBanned = u.banned;
              return (
                <tr key={u.id}>
                  <td className="p-3">
                    <p className="font-medium">
                      {u.display_name} {isMe ? <span className="text-fg-muted">(you)</span> : null}
                    </p>
                    <p className="text-xs text-fg-muted">{u.email}</p>
                  </td>
                  <td className="p-3 text-fg-muted">{new Date(u.created_at).toLocaleDateString("en")}</td>
                  <td className="space-x-1 p-3">
                    <Badge tone={u.role === "admin" ? "accent" : "neutral"}>{u.role}</Badge>
                    {isBanned ? <Badge tone="warning">banned</Badge> : null}
                  </td>
                  <td className="p-3">
                    {isMe ? null : (
                      <div className="flex justify-end gap-2">
                        <form action={setUserRole}>
                          <input type="hidden" name="user_id" value={u.id} />
                          <input type="hidden" name="role" value={u.role === "admin" ? "user" : "admin"} />
                          <Button variant="secondary" size="sm">
                            {u.role === "admin" ? "Revoke admin" : "Make admin"}
                          </Button>
                        </form>
                        {admin ? (
                          <form action={setUserBanned}>
                            <input type="hidden" name="user_id" value={u.id} />
                            <input type="hidden" name="banned" value={isBanned ? "false" : "true"} />
                            <Button variant={isBanned ? "secondary" : "ghost"} size="sm" className={isBanned ? "" : "text-red-600"}>
                              {isBanned ? "Unban" : "Ban"}
                            </Button>
                          </form>
                        ) : null}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
