-- =============================================================================
-- Playground app: Todo (reference implementation for per-user app data)
-- Pattern for every app: owner_id = auth.uid() AND can_access_project(project_id)
-- =============================================================================

create table public.todo_lists (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table public.todo_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.todo_lists (id) on delete cascade,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 500),
  done boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create index todo_lists_owner_idx on public.todo_lists (owner_id, project_id);
create index todo_items_list_idx on public.todo_items (list_id, sort_order);

alter table public.todo_lists enable row level security;
alter table public.todo_items enable row level security;

create policy "todo_lists: owner access" on public.todo_lists for all to authenticated
  using (owner_id = auth.uid() and public.can_access_project(project_id))
  with check (owner_id = auth.uid() and public.can_access_project(project_id));

create policy "todo_items: owner access" on public.todo_items for all to authenticated
  using (
    owner_id = auth.uid()
    and exists (
      select 1 from public.todo_lists l
      where l.id = list_id and l.owner_id = auth.uid() and public.can_access_project(l.project_id)
    )
  )
  with check (
    owner_id = auth.uid()
    and exists (
      select 1 from public.todo_lists l
      where l.id = list_id and l.owner_id = auth.uid() and public.can_access_project(l.project_id)
    )
  );
