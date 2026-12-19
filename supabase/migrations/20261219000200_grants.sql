-- =============================================================================
-- Explicit privileges for the Data API roles.
-- Newer Supabase projects no longer auto-grant access to tables in `public`, so every
-- table the app uses must be granted here. RLS policies still decide WHICH rows.
-- =============================================================================

grant usage on schema public to anon, authenticated, service_role;

-- Public content (CV + published projects): readable by everyone, writable by admins via RLS.
grant select on public.cv_profile, public.cv_sections, public.cv_items, public.projects to anon;
grant select, insert, update, delete
  on public.cv_profile, public.cv_sections, public.cv_items, public.projects
  to authenticated;

-- Profiles: read own (admins: all); only display_name/role are updatable (see init migration).
grant select on public.profiles to authenticated;

-- Membership & invites: admin-managed via RLS; members can read their own membership.
grant select, insert, update, delete on public.project_members, public.project_invites to authenticated;

-- Per-user app data.
grant select, insert, update, delete on public.todo_lists, public.todo_items to authenticated;

-- Server-side service role (bypasses RLS; used only in src/lib/supabase/admin.ts).
grant all on all tables in schema public to service_role;

-- Functions referenced from RLS policies are executed as the calling role.
grant execute on function public.is_admin(), public.is_banned(), public.can_access_project(uuid)
  to anon, authenticated, service_role;
