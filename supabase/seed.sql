-- Starter content so the site isn't empty after `supabase db reset`.
-- Edit everything from /admin afterwards.

insert into public.cv_profile (id, full_name, headline, summary_md, location, email, links)
values (
  1,
  'Your Name',
  'Software Engineer',
  'I build things for the web. This CV is fully editable from the **admin panel**.',
  'Earth',
  'you@example.com',
  '[{"label": "GitHub", "url": "https://github.com/"}, {"label": "LinkedIn", "url": "https://linkedin.com/"}]'
)
on conflict (id) do nothing;

with s as (
  insert into public.cv_sections (kind, title, sort_order)
  values ('experience', 'Experience', 0), ('education', 'Education', 1), ('skills', 'Skills', 2)
  returning id, kind
)
insert into public.cv_items (section_id, title, org, start_date, end_date, is_current, description_md, tags, sort_order)
select id, v.title, v.org, v.start_date, v.end_date, v.is_current, v.description_md, v.tags, v.sort_order
from s
join (values
  ('experience', 'Software Engineer', 'Some Company', date '2022-01-01', null::date, true,
   E'- Built cool things\n- Shipped other cool things', array['TypeScript', 'React'], 0),
  ('education', 'BSc Computer Science', 'Some University', date '2018-09-01', date '2022-06-30', false,
   '', array[]::text[], 0),
  ('skills', 'Languages & Tools', '', null::date, null::date, false,
   '', array['TypeScript', 'React', 'Next.js', 'PostgreSQL', 'Supabase'], 0)
) as v(kind, title, org, start_date, end_date, is_current, description_md, tags, sort_order)
  on v.kind = s.kind;

insert into public.projects (slug, title, short_description, body_md, tags, component_key, status, access_mode, sort_order)
values (
  'todo',
  'Todo lists',
  'Multi-user todo lists - sign in and get your own private lists.',
  'A tiny todo app. Every user gets their **own** lists, enforced by Postgres row level security.',
  array['nextjs', 'supabase', 'rls'],
  'todo',
  'published',
  'auth',
  0
)
on conflict (slug) do nothing;
