// Security tests for the migrations + RLS policies, run against real Postgres (PGlite, no Docker)
// with a minimal stub of Supabase's auth/storage schemas and roles.
//   npm run test:db
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const db = await PGlite.create({ extensions: { pgcrypto } });

const STUB = `
create schema if not exists extensions;
create schema auth;
create schema storage;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public, auth, storage, extensions to anon, authenticated, service_role;
-- Like new Supabase projects: NO automatic grants on public tables/functions; migrations must grant explicitly.
alter default privileges in schema public revoke execute on functions from public;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb default '{}'::jsonb
);
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
create function auth.role() returns text language sql stable as $$
  select auth.jwt() ->> 'role' $$;
grant execute on all functions in schema auth to anon, authenticated, service_role;

create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid default auth.uid(), owner_id text default auth.uid()::text);
alter table storage.objects enable row level security;
grant all on storage.objects to anon, authenticated, service_role;
`;

await db.exec(STUB);
const migDir = join(root, "supabase/migrations");
for (const f of readdirSync(migDir).sort()) {
  await db.exec(readFileSync(join(migDir, f), "utf8"));
  console.log("applied", f);
}

let passed = 0;
let failed = 0;
function check(name, cond, extra = "") {
  if (cond) {
    passed++;
    console.log("  ✓", name);
  } else {
    failed++;
    console.log("  ✗", name, extra);
  }
}

async function as(user, fn) {
  await db.exec("reset role");
  if (user === "anon") {
    await db.query(`select set_config('request.jwt.claims', '{"role":"anon"}', false)`);
    await db.exec("set role anon");
  } else if (user) {
    const claims = JSON.stringify({ sub: user.id, email: user.email, role: "authenticated" });
    await db.query(`select set_config('request.jwt.claims', $1, false)`, [claims]);
    await db.exec("set role authenticated");
  }
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
    await db.query(`select set_config('request.jwt.claims', '', false)`);
  }
}

async function throws(fn) {
  try {
    await fn();
    return null;
  } catch (e) {
    return e.message;
  }
}

async function mkUser(email, name) {
  const r = await db.query(
    `insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`,
    [email, JSON.stringify({ display_name: name })],
  );
  return { id: r.rows[0].id, email };
}

const alice = await mkUser("alice@example.com", "Alice");
const bob = await mkUser("bob@example.com", "Bob");
const carol = await mkUser("carol@example.com", "Carol");
await db.query(`update public.profiles set role = 'admin' where id = $1`, [alice.id]);

await db.exec(readFileSync(join(root, "supabase/seed.sql"), "utf8"));
console.log("applied seed.sql");

console.log("\nprofiles");
{
  const p = await db.query(`select display_name, role from public.profiles where id = $1`, [bob.id]);
  check("profile auto-created with display_name from metadata", p.rows[0]?.display_name === "Bob");
  await throws(() => as(bob, () => db.query(`update public.profiles set role='admin' where id=$1`, [bob.id])));
  const after = await db.query(`select role from public.profiles where id=$1`, [bob.id]);
  check("role unchanged after attempt", after.rows[0].role === "user");
  const e2 = await throws(() =>
    as(bob, () => db.query(`update public.profiles set role='admin' where id=$1`, [bob.id])),
  );
  check("promotion attempt raises", !!e2, e2);
  await as(bob, () => db.query(`update public.profiles set display_name='Bobby' where id=$1`, [bob.id]));
  const dn = await db.query(`select display_name from public.profiles where id=$1`, [bob.id]);
  check("user can edit own display_name", dn.rows[0].display_name === "Bobby");
  const e3 = await throws(() =>
    as(bob, () => db.query(`update public.profiles set email='x@y.z' where id=$1`, [bob.id])),
  );
  check("user cannot change profiles.email (column grant)", !!e3, e3);
  const seen = await as(bob, () => db.query(`select id from public.profiles`));
  check("user sees only own profile", seen.rows.length === 1);
  const seenAdmin = await as(alice, () => db.query(`select id from public.profiles`));
  check("admin sees all profiles", seenAdmin.rows.length === 3);
  const anonSeen = await throws(() => as("anon", () => db.query(`select id from public.profiles`)));
  const anonRows = anonSeen ? [] : (await as("anon", () => db.query(`select id from public.profiles`))).rows;
  check("anon sees no profiles", anonRows.length === 0);
  await as(alice, () => db.query(`update public.profiles set role='admin' where id=$1`, [carol.id]));
  const c = await db.query(`select role from public.profiles where id=$1`, [carol.id]);
  check("admin can change another user's role", c.rows[0].role === "admin");
  await db.query(`update public.profiles set role='user' where id=$1`, [carol.id]);
}

console.log("\nCV + projects visibility");
{
  const cv = await as("anon", () => db.query(`select full_name from public.cv_profile`));
  check("anon can read CV", cv.rows.length === 1);
  const items = await as("anon", () => db.query(`select id from public.cv_items`));
  check("seeded CV items visible", items.rows.length === 3);
  const e = await throws(() => as("anon", () => db.query(`update public.cv_profile set full_name='hacked'`)));
  const cv2 = await db.query(`select full_name from public.cv_profile`);
  check("anon cannot edit CV", cv2.rows[0].full_name !== "hacked", e);
  await as(bob, () => db.query(`update public.cv_profile set full_name='hacked'`));
  const cv3 = await db.query(`select full_name from public.cv_profile`);
  check("user cannot edit CV", cv3.rows[0].full_name !== "hacked");
  await as(alice, () => db.query(`update public.cv_profile set headline='Admin edit'`));
  const cv4 = await db.query(`select headline from public.cv_profile`);
  check("admin can edit CV", cv4.rows[0].headline === "Admin edit");

  await as(alice, () =>
    db.query(`insert into public.projects (slug, title, status) values ('secret-draft', 'Draft', 'draft')`),
  );
  const pAnon = await as("anon", () => db.query(`select slug from public.projects`));
  check("anon sees only published projects", !pAnon.rows.some((r) => r.slug === "secret-draft") && pAnon.rows.length > 0);
  const pAdmin = await as(alice, () => db.query(`select slug from public.projects`));
  check("admin sees drafts", pAdmin.rows.some((r) => r.slug === "secret-draft"));
  const e2 = await throws(() =>
    as(bob, () => db.query(`insert into public.projects (slug, title) values ('x', 'X')`)),
  );
  check("user cannot create projects", !!e2, e2);
  const e3 = await throws(() => as(alice, () => db.query(`insert into public.projects (slug, title) values ('Bad Slug', 'X')`)));
  check("slug format enforced", !!e3, e3);
}

const todoId = (await db.query(`select id from public.projects where slug='todo'`)).rows[0].id;

console.log("\ntodo app (access_mode = auth)");
{
  const e0 = await throws(() =>
    as("anon", () => db.query(`insert into public.todo_lists (project_id, name) values ($1, 'x')`, [todoId])),
  );
  check("anon cannot create lists", !!e0, e0);

  const bl = await as(bob, () =>
    db.query(`insert into public.todo_lists (project_id, name) values ($1, 'Bob list') returning id, owner_id`, [todoId]),
  );
  check("signed-in user can create own list (owner_id defaults to auth.uid())", bl.rows[0].owner_id === bob.id);
  const bobList = bl.rows[0].id;
  await as(bob, () => db.query(`insert into public.todo_items (list_id, text) values ($1, 'milk')`, [bobList]));

  const cs = await as(carol, () => db.query(`select id from public.todo_lists`));
  check("other users cannot see Bob's lists", cs.rows.length === 0);
  const ci = await as(carol, () => db.query(`select id from public.todo_items`));
  check("other users cannot see Bob's items", ci.rows.length === 0);
  const e1 = await throws(() =>
    as(carol, () => db.query(`insert into public.todo_items (list_id, text) values ($1, 'evil')`, [bobList])),
  );
  check("other users cannot add items to Bob's list", !!e1, e1);
  const e2 = await throws(() =>
    as(carol, () =>
      db.query(`insert into public.todo_lists (project_id, owner_id, name) values ($1, $2, 'spoof')`, [todoId, bob.id]),
    ),
  );
  check("cannot create rows owned by someone else", !!e2, e2);
  await as(carol, () => db.query(`delete from public.todo_lists where id=$1`, [bobList]));
  const still = await db.query(`select id from public.todo_lists where id=$1`, [bobList]);
  check("other users cannot delete Bob's list", still.rows.length === 1);

  console.log("\naccess_mode = invite");
  await db.query(`update public.projects set access_mode='invite' where id=$1`, [todoId]);
  const bs = await as(bob, () => db.query(`select id from public.todo_lists`));
  check("non-member loses access to app data when project becomes invite-only", bs.rows.length === 0);
  const canB = await as(bob, () => db.query(`select public.can_access_project($1) ok`, [todoId]));
  check("can_access_project false for non-member", canB.rows[0].ok === false);

  const e3 = await throws(() =>
    as(bob, () => db.query(`select public.admin_add_project_member($1, 'bob@example.com')`, [todoId])),
  );
  check("non-admin cannot add members", !!e3, e3);
  await as(alice, () => db.query(`select public.admin_add_project_member($1, 'BOB@example.com')`, [todoId]));
  const bs2 = await as(bob, () => db.query(`select id from public.todo_lists`));
  check("member regains access (email match case-insensitive)", bs2.rows.length === 1);
  const e4 = await throws(() =>
    as(alice, () => db.query(`select public.admin_add_project_member($1, 'nobody@example.com')`, [todoId])),
  );
  check("adding unknown email gives helpful error", /send an invite/.test(e4 ?? ""), e4);

  const inv = await as(alice, () =>
    db.query(`insert into public.project_invites (project_id, email) values ($1, 'carol@example.com') returning token`, [
      todoId,
    ]),
  );
  const token = inv.rows[0].token;
  check("invite token generated", typeof token === "string" && token.length === 48);
  const invSeen = await as(bob, () => db.query(`select id from public.project_invites`));
  check("non-admin cannot read invites", invSeen.rows.length === 0);
  const e5 = await throws(() => as(bob, () => db.query(`select public.accept_project_invite($1)`, [token])));
  check("invite cannot be used by a different email", /different email/.test(e5 ?? ""), e5);
  const e6 = await throws(() => as("anon", () => db.query(`select public.accept_project_invite($1)`, [token])));
  check("anon cannot accept invites", !!e6, e6);
  const acc = await as(carol, () => db.query(`select public.accept_project_invite($1) slug`, [token]));
  check("invited user accepts and gets slug back", acc.rows[0].slug === "todo");
  const canC = await as(carol, () => db.query(`select public.can_access_project($1) ok`, [todoId]));
  check("invited user now has access", canC.rows[0].ok === true);
  await as(alice, () => db.query(`delete from public.project_members where user_id=$1`, [carol.id]));
  const replay = await throws(() => as(carol, () => db.query(`select public.accept_project_invite($1)`, [token])));
  check("removed member cannot replay a used invite", /already been used/.test(replay ?? ""), replay);
  const canC2 = await as(carol, () => db.query(`select public.can_access_project($1) ok`, [todoId]));
  check("removed member stays removed", canC2.rows[0].ok === false);
  await as(alice, () => db.query(`select public.admin_add_project_member($1, 'carol@example.com')`, [todoId]));
  await db.query(`update public.project_invites set expires_at = now() - interval '1 day'`);
  const e7 = await throws(() => as(carol, () => db.query(`select public.accept_project_invite($1)`, [token])));
  check("expired invite rejected", /expired/.test(e7 ?? ""), e7);

  console.log("\nstatus = draft");
  await db.query(`update public.projects set status='draft', access_mode='auth' where id=$1`, [todoId]);
  const bs3 = await as(bob, () => db.query(`select id from public.todo_lists`));
  check("unpublished project hides app data from users", bs3.rows.length === 0);
  const canA = await as(alice, () => db.query(`select public.can_access_project($1) ok`, [todoId]));
  check("admin can still access drafts", canA.rows[0].ok === true);
  await db.query(`update public.projects set status='published' where id=$1`, [todoId]);

  console.log("\nbans");
  await db.query(`update public.projects set access_mode='auth' where id=$1`, [todoId]);
  const e8 = await throws(() =>
    as(bob, () => db.query(`update public.profiles set banned=true where id=$1`, [bob.id])),
  );
  check("users cannot change ban flags", !!e8, e8);
  const e9 = await throws(() =>
    as(alice, () => db.query(`update public.profiles set banned=true where id=$1`, [bob.id])),
  );
  check("only the server (service role) can ban", !!e9, e9);
  await db.query(`update public.profiles set banned=true where id=$1`, [bob.id]);
  const bb = await as(bob, () => db.query(`select id from public.todo_lists`));
  check("banned user's existing session loses app data access", bb.rows.length === 0);
  const e10 = await throws(() =>
    as(bob, () => db.query(`insert into public.todo_lists (project_id, name) values ($1, 'x')`, [todoId])),
  );
  check("banned user cannot write app data", !!e10, e10);
  await db.query(`update public.profiles set banned=true where id=$1`, [alice.id]);
  const ab = await as(alice, () => db.query(`select public.is_admin() ok`));
  check("banned admin loses admin rights", ab.rows[0].ok === false);
  await db.query(`update public.profiles set banned=false where id in ($1, $2)`, [alice.id, bob.id]);

  console.log("\ncascades");
  await db.query(`delete from auth.users where id=$1`, [bob.id]);
  const left = await db.query(`select count(*)::int n from public.todo_lists`);
  check("deleting a user removes their app data", left.rows[0].n === 0);
}

console.log("\nmaintenance app");
{
  const mp = (await db.query(`select id, access_mode from public.projects where slug='maintenance'`)).rows[0];
  check("maintenance project registered with login required", mp?.access_mode === "auth");
  const dave = await mkUser("dave@example.com", "Dave");
  const erin = await mkUser("erin@example.com", "Erin");

  const e0 = await throws(() =>
    as("anon", () => db.query(`insert into public.maint_categories (project_id, name) values ($1, 'Car')`, [mp.id])),
  );
  check("anon cannot create categories", !!e0, e0);

  const cat = await as(dave, () =>
    db.query(`insert into public.maint_categories (project_id, name, emoji) values ($1, 'Car', '🚗') returning id`, [mp.id]),
  );
  const catId = cat.rows[0].id;
  const it = await as(dave, () =>
    db.query(
      `insert into public.maint_items (project_id, category_id, name, interval_value, interval_unit, last_done_at)
       values ($1, $2, 'Oil change', 6, 'month', '2026-01-01') returning id, owner_id`,
      [mp.id, catId],
    ),
  );
  const itemId = it.rows[0].id;
  check("user creates own item (owner defaults to auth.uid())", it.rows[0].owner_id === dave.id);
  await as(dave, () => db.query(`insert into public.maint_logs (item_id, done_at) values ($1, '2026-01-01')`, [itemId]));

  const seen = await as(erin, () =>
    db.query(`select (select count(*) from public.maint_items)::int i, (select count(*) from public.maint_logs)::int l,
                     (select count(*) from public.maint_categories)::int c`),
  );
  check("other users see none of Dave's categories/items/logs", seen.rows[0].i + seen.rows[0].l + seen.rows[0].c === 0);
  const e1 = await throws(() =>
    as(erin, () => db.query(`insert into public.maint_logs (item_id, done_at) values ($1, current_date)`, [itemId])),
  );
  check("other users cannot log on Dave's item", !!e1, e1);
  const e2 = await throws(() =>
    as(erin, () =>
      db.query(
        `insert into public.maint_items (project_id, category_id, name, interval_value, interval_unit)
         values ($1, $2, 'x', 1, 'day')`,
        [mp.id, catId],
      ),
    ),
  );
  check("cannot attach an item to someone else's category", !!e2, e2);
  const e3 = await throws(() =>
    as(dave, () =>
      db.query(`insert into public.maint_items (project_id, name, interval_value, interval_unit) values ($1, 'x', 1, 'fortnight')`, [
        mp.id,
      ]),
    ),
  );
  check("interval unit validated", !!e3, e3);

  await db.query(`update public.maint_items set last_notified_stage='overdue', last_notified_on=current_date where id=$1`, [itemId]);
  const e4 = await throws(() =>
    as(dave, () => db.query(`update public.maint_items set last_notified_stage=null where id=$1`, [itemId])),
  );
  check("users cannot tamper with notification bookkeeping", !!e4, e4);
  await as(dave, () => db.query(`update public.maint_items set last_done_at=current_date where id=$1`, [itemId]));
  const reset = await db.query(`select last_notified_stage, last_notified_on from public.maint_items where id=$1`, [itemId]);
  check("marking done resets the reminder cycle", reset.rows[0].last_notified_stage === null && reset.rows[0].last_notified_on === null);

  await as(dave, () => db.query(`delete from public.maint_categories where id=$1`, [catId]));
  const orphan = await db.query(`select category_id from public.maint_items where id=$1`, [itemId]);
  check("deleting a category keeps its items (uncategorised)", orphan.rows.length === 1 && orphan.rows[0].category_id === null);

  console.log("\npush subscriptions");
  await as(dave, () =>
    db.query(`insert into public.push_subscriptions (endpoint, p256dh, auth) values ('https://push.example/abc', 'k', 'a')`),
  );
  const ps = await as(erin, () => db.query(`select id from public.push_subscriptions`));
  check("users cannot see others' push subscriptions", ps.rows.length === 0);
  const e5 = await throws(() =>
    as(erin, () =>
      db.query(`insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, 'https://push.example/x', 'k', 'a')`, [
        dave.id,
      ]),
    ),
  );
  check("cannot register a subscription for someone else", !!e5, e5);
  const e6 = await throws(() =>
    as(dave, () => db.query(`insert into public.push_subscriptions (endpoint, p256dh, auth) values ('http://insecure', 'k', 'a')`)),
  );
  check("push endpoint must be https", !!e6, e6);

  await db.query(`update public.projects set status='draft' where id=$1`, [mp.id]);
  const hidden = await as(dave, () => db.query(`select id from public.maint_items`));
  check("unpublished app hides maintenance data", hidden.rows.length === 0);
  await db.query(`update public.projects set status='published' where id=$1`, [mp.id]);
}

console.log("\nstorage");
{
  const e = await throws(() =>
    as(carol, () => db.query(`insert into storage.objects (bucket_id, name) values ('public-media', 'x.png')`)),
  );
  check("non-admin cannot upload", !!e, e);
  const ok = await throws(() =>
    as(alice, () => db.query(`insert into storage.objects (bucket_id, name) values ('public-media', 'x.png')`)),
  );
  check("admin can upload", ok === null, ok);
  const e2 = await throws(() =>
    as(alice, () => db.query(`select public.release_storage_ownership($1)`, [alice.id])),
  );
  check("signed-in users cannot call release_storage_ownership", !!e2, e2);
  await db.exec("set role service_role");
  await db.query(`select public.release_storage_ownership($1)`, [alice.id]);
  await db.exec("reset role");
  const owned = await db.query(`select count(*)::int n from storage.objects where owner = $1 or owner_id = $2`, [
    alice.id,
    alice.id,
  ]);
  check("service role releases a user's storage ownership", owned.rows[0].n === 0);
  const b = await db.query(`select public from storage.buckets where id='public-media'`);
  check("public-media bucket exists and is public", b.rows[0]?.public === true);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
