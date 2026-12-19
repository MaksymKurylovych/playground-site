-- =============================================================================
-- Playground app: Maintenance countdowns + shared web push subscriptions
-- Same pattern as the todo app: owner_id = auth.uid() AND can_access_project(project_id)
-- =============================================================================

create table public.maint_categories (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  emoji text check (emoji is null or char_length(emoji) <= 8),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table public.maint_items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  category_id uuid references public.maint_categories (id) on delete set null,
  name text not null check (char_length(name) between 1 and 80),
  notes text not null default '' check (char_length(notes) <= 1000),
  interval_value int not null check (interval_value between 1 and 1000),
  interval_unit text not null check (interval_unit in ('day', 'week', 'month', 'year')),
  last_done_at date not null default current_date,
  remind_days_before int not null default 7 check (remind_days_before between 0 and 365),
  -- Server-side bookkeeping for push reminders (reset when the item is marked done).
  last_notified_stage text check (last_notified_stage in ('soon', 'due', 'overdue')),
  last_notified_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.maint_logs (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.maint_items (id) on delete cascade,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  done_at date not null,
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);

create index maint_categories_owner_idx on public.maint_categories (owner_id, project_id);
create index maint_items_owner_idx on public.maint_items (owner_id, project_id);
create index maint_logs_item_idx on public.maint_logs (item_id, done_at desc);

create trigger maint_items_set_updated_at before update on public.maint_items
  for each row execute function public.set_updated_at();

-- An item's category must belong to the same owner and project.
create or replace function public.maint_check_category()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.category_id is not null and not exists (
    select 1 from public.maint_categories c
    where c.id = new.category_id and c.owner_id = new.owner_id and c.project_id = new.project_id
  ) then
    raise exception 'Invalid category';
  end if;
  return new;
end;
$$;

create trigger maint_items_check_category before insert or update of category_id, owner_id, project_id
  on public.maint_items for each row execute function public.maint_check_category();

-- Changing the schedule (e.g. marking done) restarts the reminder cycle.
create or replace function public.maint_reset_notified()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.last_done_at is distinct from old.last_done_at
     or new.interval_value is distinct from old.interval_value
     or new.interval_unit is distinct from old.interval_unit
     or new.remind_days_before is distinct from old.remind_days_before then
    new.last_notified_stage = null;
    new.last_notified_on = null;
  end if;
  return new;
end;
$$;

create trigger maint_items_reset_notified before update on public.maint_items
  for each row execute function public.maint_reset_notified();

alter table public.maint_categories enable row level security;
alter table public.maint_items enable row level security;
alter table public.maint_logs enable row level security;

create policy "maint_categories: owner access" on public.maint_categories for all to authenticated
  using (owner_id = auth.uid() and public.can_access_project(project_id))
  with check (owner_id = auth.uid() and public.can_access_project(project_id));

create policy "maint_items: owner access" on public.maint_items for all to authenticated
  using (owner_id = auth.uid() and public.can_access_project(project_id))
  with check (owner_id = auth.uid() and public.can_access_project(project_id));

create policy "maint_logs: owner access" on public.maint_logs for all to authenticated
  using (
    owner_id = auth.uid()
    and exists (
      select 1 from public.maint_items i
      where i.id = item_id and i.owner_id = auth.uid() and public.can_access_project(i.project_id)
    )
  )
  with check (
    owner_id = auth.uid()
    and exists (
      select 1 from public.maint_items i
      where i.id = item_id and i.owner_id = auth.uid() and public.can_access_project(i.project_id)
    )
  );

grant select, insert, update, delete on public.maint_categories, public.maint_logs to authenticated;
-- Column-level UPDATE: notification bookkeeping (last_notified_*) is written by the server (service role) only.
grant select, insert, delete on public.maint_items to authenticated;
grant update (category_id, name, notes, interval_value, interval_unit, last_done_at, remind_days_before)
  on public.maint_items to authenticated;

-- -----------------------------------------------------------------------------
-- Web push subscriptions (shared by any app that wants to notify a user)
-- -----------------------------------------------------------------------------
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://'),
  p256dh text not null,
  auth text not null,
  user_agent text not null default '',
  -- IANA zone of the device, so reminders use the user's local "today".
  time_zone text not null default 'UTC' check (char_length(time_zone) <= 64),
  created_at timestamptz not null default now()
);

create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

create policy "push_subscriptions: own" on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, delete on public.push_subscriptions to authenticated;
grant all on public.maint_categories, public.maint_items, public.maint_logs, public.push_subscriptions
  to service_role;

-- Register the app as a playground project (login required). Edit it in /admin.
insert into public.projects (slug, title, short_description, body_md, tags, component_key, status, access_mode, sort_order)
values (
  'maintenance',
  'Maintenance countdown',
  'Recurring maintenance reminders - oil changes, filters, anything with an interval.',
  'Track things that need doing every so often. Add an item with an interval, press **Done** when you do it and the countdown starts over. Overdue items count up in red. Enable notifications to get a push reminder on your phone.',
  array['nextjs', 'supabase', 'pwa'],
  'maintenance',
  'published',
  'auth',
  1
)
on conflict (slug) do nothing;
