-- =============================================================================
-- Playground site: core schema
--   * profiles (role-based admin)
--   * CV (profile / sections / items)
--   * playground projects + per-project access (public / auth / invite)
--   * storage bucket for project covers & avatar
-- Every table has RLS enabled (deny by default) with explicit policies.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- Generic helpers
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Profiles
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text,
  role text not null default 'user' check (role in ('user', 'admin')),
  -- Mirrors the Auth ban so RLS stops a banned user immediately, even with a still-valid JWT.
  banned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- SECURITY DEFINER so RLS policies can call it without recursing into profiles RLS.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin' and not p.banned
  );
$$;

create or replace function public.is_banned()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.banned from public.profiles p where p.id = auth.uid()), false);
$$;

-- Create a profile whenever a user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1))
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep profiles.email in sync when a user changes their email.
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();

-- Only admins (or the service role) may change roles; only the service role may change bans.
create or replace function public.guard_profile_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role is distinct from old.role
     and coalesce(auth.role(), '') <> 'service_role'
     and auth.uid() is not null
     and not public.is_admin() then
    raise exception 'Only admins can change roles';
  end if;
  if new.banned is distinct from old.banned
     and coalesce(auth.role(), '') <> 'service_role'
     and auth.uid() is not null then
    raise exception 'Bans can only be changed by the server';
  end if;
  return new;
end;
$$;

create trigger profiles_guard_role
  before update on public.profiles
  for each row execute function public.guard_profile_role();

alter table public.profiles enable row level security;

create policy "profiles: read own or admin"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or public.is_admin());

create policy "profiles: update own or admin"
  on public.profiles for update
  to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- Column-level grants: clients can only ever touch display_name and role (role guarded above).
revoke insert, update, delete on public.profiles from authenticated, anon;
grant update (display_name, role) on public.profiles to authenticated;

-- -----------------------------------------------------------------------------
-- CV
-- -----------------------------------------------------------------------------
create table public.cv_profile (
  id int primary key default 1 check (id = 1),
  full_name text not null default 'Your Name',
  headline text not null default '',
  summary_md text not null default '',
  location text not null default '',
  email text not null default '',
  avatar_url text,
  links jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table public.cv_sections (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'custom'
    check (kind in ('experience', 'education', 'skills', 'certifications', 'projects', 'custom')),
  title text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.cv_items (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.cv_sections (id) on delete cascade,
  title text not null,
  subtitle text not null default '',
  org text not null default '',
  location text not null default '',
  start_date date,
  end_date date,
  is_current boolean not null default false,
  description_md text not null default '',
  url text,
  tags text[] not null default '{}',
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index cv_items_section_idx on public.cv_items (section_id, sort_order);

create trigger cv_profile_set_updated_at before update on public.cv_profile
  for each row execute function public.set_updated_at();
create trigger cv_sections_set_updated_at before update on public.cv_sections
  for each row execute function public.set_updated_at();
create trigger cv_items_set_updated_at before update on public.cv_items
  for each row execute function public.set_updated_at();

alter table public.cv_profile enable row level security;
alter table public.cv_sections enable row level security;
alter table public.cv_items enable row level security;

create policy "cv_profile: public read" on public.cv_profile for select using (true);
create policy "cv_profile: admin write" on public.cv_profile for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "cv_sections: public read" on public.cv_sections for select using (true);
create policy "cv_sections: admin write" on public.cv_sections for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "cv_items: public read" on public.cv_items for select using (true);
create policy "cv_items: admin write" on public.cv_items for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- Playground projects
-- -----------------------------------------------------------------------------
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null,
  short_description text not null default '',
  body_md text not null default '',
  cover_image_url text,
  tags text[] not null default '{}',
  component_key text,
  external_url text,
  repo_url text,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  access_mode text not null default 'public' check (access_mode in ('public', 'auth', 'invite')),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index projects_status_sort_idx on public.projects (status, sort_order);

create trigger projects_set_updated_at before update on public.projects
  for each row execute function public.set_updated_at();

create table public.project_members (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('member', 'owner')),
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create index project_members_user_idx on public.project_members (user_id);

create table public.project_invites (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  email text not null,
  token text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz,
  accepted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index project_invites_project_idx on public.project_invites (project_id);

alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.project_invites enable row level security;

create policy "projects: read published or admin" on public.projects for select
  using (status = 'published' or public.is_admin());
create policy "projects: admin write" on public.projects for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "project_members: read own or admin" on public.project_members for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy "project_members: admin write" on public.project_members for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "project_invites: admin only" on public.project_invites for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Central access rule used by the app AND by per-app RLS policies.
create or replace function public.can_access_project(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    public.is_admin()
    or not public.is_banned() and exists (
      select 1
      from public.projects p
      where p.id = p_project_id
        and p.status = 'published'
        and (
          p.access_mode = 'public'
          or (p.access_mode = 'auth' and auth.uid() is not null)
          or (
            p.access_mode = 'invite'
            and exists (
              select 1 from public.project_members m
              where m.project_id = p.id and m.user_id = auth.uid()
            )
          )
        )
    );
$$;

-- Accept an invite: the signed-in user's email must match the invited email.
create or replace function public.accept_project_invite(p_token text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite public.project_invites%rowtype;
  v_slug text;
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if public.is_banned() then
    raise exception 'Account is banned';
  end if;

  select * into v_invite from public.project_invites where token = p_token;
  if not found then
    raise exception 'Invite not found';
  end if;
  if v_invite.expires_at < now() then
    raise exception 'Invite expired';
  end if;
  if lower(v_invite.email) <> v_email then
    raise exception 'This invite was sent to a different email address';
  end if;

  -- Single use: consume atomically so a removed member can't replay the link.
  update public.project_invites
     set accepted_at = now(), accepted_by = auth.uid()
   where id = v_invite.id and accepted_at is null;
  if not found then
    raise exception 'Invite has already been used';
  end if;

  insert into public.project_members (project_id, user_id)
  values (v_invite.project_id, auth.uid())
  on conflict do nothing;

  select slug into v_slug from public.projects where id = v_invite.project_id;
  return v_slug;
end;
$$;

-- Admin helper: add a member by the email they signed up with.
create or replace function public.admin_add_project_member(p_project_id uuid, p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  if not public.is_admin() then
    raise exception 'Admins only';
  end if;
  select id into v_user from public.profiles where lower(email) = lower(trim(p_email));
  if v_user is null then
    raise exception 'No user with that email has signed up yet - send an invite link instead';
  end if;
  insert into public.project_members (project_id, user_id)
  values (p_project_id, v_user)
  on conflict do nothing;
end;
$$;

revoke execute on function public.accept_project_invite(text) from anon, public;
revoke execute on function public.admin_add_project_member(uuid, text) from anon, public;
grant execute on function public.accept_project_invite(text) to authenticated;
grant execute on function public.admin_add_project_member(uuid, text) to authenticated;

-- Storage refuses to delete users who own objects; the server calls this (service role) first.
create or replace function public.release_storage_ownership(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update storage.objects
     set owner = null, owner_id = null
   where owner = p_user_id or owner_id = p_user_id::text;
$$;

revoke execute on function public.release_storage_ownership(uuid) from anon, authenticated, public;
grant execute on function public.release_storage_ownership(uuid) to service_role;

-- -----------------------------------------------------------------------------
-- Storage: public bucket for images, admin-only writes
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('public-media', 'public-media', true, 5242880,
        array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml'])
on conflict (id) do nothing;

create policy "public-media: admin insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'public-media' and public.is_admin());
create policy "public-media: admin update" on storage.objects for update to authenticated
  using (bucket_id = 'public-media' and public.is_admin());
create policy "public-media: admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'public-media' and public.is_admin());
