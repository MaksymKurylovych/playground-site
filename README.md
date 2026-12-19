# playground-site

A personal website starter: a CV on the front page and a **playground** of small side projects.

The idea is to have one place to keep experimenting. Most playground projects are small apps that live right inside this repo (a todo list, little games, handy tools...). Others are just a write-up with a link to somewhere else. New ones can be added at any time without touching the existing ones.

Everything runs on free tiers, so hosting the site costs nothing.

## Features

- **CV page** (`/`): rendered from the database and editable in the admin panel. Has a print-friendly layout, so "Save as PDF" in the browser gives a decent PDF.
- **Playground** (`/playground`): project cards with tags and filtering.
- **Project pages** (`/playground/<slug>`): a write-up plus the embedded app, if the project has one.
- **Accounts**: one account works for all playground apps. Each project can be:
  - `public`: anyone can use it
  - `auth`: requires login, and every user gets their own data
  - `invite`: only people the admin adds or invites
- **Admin panel** (`/admin`): manage projects, the CV, members/invites and users. No content is hardcoded.
- **Maintenance countdown** app: recurring reminders (oil change, filters, anything with an interval) with push notifications on your phone.
- Installable as an app (PWA) and Vercel Analytics built in.
- Dark mode, because of course.

## Tech stack

| What | Used |
| --- | --- |
| Framework | [Next.js 16](https://nextjs.org) (App Router, Server Actions), TypeScript |
| Styling | Tailwind CSS 4 |
| Database, auth, file storage | [Supabase](https://supabase.com) (Postgres with Row Level Security) |
| Hosting | [Vercel](https://vercel.com) Hobby plan |
| Email | [Resend](https://resend.com) as SMTP for Supabase Auth |
| CI | GitHub Actions |

## Project structure

```
src/
  app/
    (site)/            public pages: CV, playground, project pages, account
    (auth)/            login, signup, password reset
    admin/             admin panel
    auth/              auth callback + sign out routes
    api/health/        health check (used by the keep-alive workflow)
    api/cron/          scheduled jobs (daily maintenance reminders)
  components/          shared UI
  lib/                 supabase clients, auth helpers, data access, types
  playground/
    registry.ts        list of all embedded apps
    apps/              one folder per app (todo, maintenance, counter, ...)
  proxy.ts             keeps the auth session fresh, protects /admin and /account
supabase/
  migrations/          database schema + RLS policies
  seed.sql             starter content
  tests/               database security tests
```

## How playground projects work

A project has two parts:

1. **Content** such as title, description, tags, cover image, status and access mode. It lives in the `projects` table and is edited in the admin panel.
2. **Code** (optional): a React component in `src/playground/apps/<name>/`, registered in `src/playground/registry.ts`. In the admin panel you pick which app a project should show.

Access control is done in the database, not just in the UI. The `public.can_access_project()` function holds the rules for the three access modes, and every app table uses it in its RLS policies together with `owner_id = auth.uid()`. So even if something goes wrong in the frontend, users can't read each other's data.

### Adding a new project

1. Create the app in `src/playground/apps/<name>/index.tsx`. It receives the project and the current user as props. `apps/todo` is a good example of an app with per-user data; `apps/counter` is the simplest possible one.
2. Register it in `src/playground/registry.ts`.
3. If it needs to store data, add a migration:
   ```bash
   npx supabase migration new <name>
   ```
   Follow the same pattern as the todo tables (`owner_id`, `project_id`, RLS using `can_access_project`), and remember to `grant` the table to `authenticated`.
4. Add a couple of cases to `supabase/tests/rls.test.mjs` and run `npm run test:db`.
5. Push the migration (`npm run db:push`), deploy, then create the project in `/admin` and publish it.

### Projects from other repos (multi-zones)

A playground project can also be a completely separate app (its own repo, its own deployment, any framework) that still shows up under `/playground/<slug>` on this site. This uses Next.js [multi-zones](https://nextjs.org/docs/app/guides/multi-zones): the main site proxies that path to the other deployment.

1. In the other app, serve everything under `/playground/<slug>`:
   - Next.js: `basePath: "/playground/<slug>"` in `next.config.ts`
   - Vite: `base: "/playground/<slug>/"`
2. Deploy it (e.g. as its own Vercel project) and check that `https://<other-app>.vercel.app/playground/<slug>` works.
3. Add it to the `PLAYGROUND_ZONES` environment variable of **this** site and redeploy:
   ```
   PLAYGROUND_ZONES=my-game=https://my-game.vercel.app,notes=https://notes-app.vercel.app
   ```
4. In `/admin`, create a project with the same slug (no embedded app) so it gets a card in the playground.

Because the zone runs on the same domain, it receives the same Supabase auth cookies. If it uses the same Supabase project, users are already signed in. It can also reuse `can_access_project()` in its own RLS policies. Access control inside the zone is up to that app.

If the zone is a Next.js app that uses Server Actions, add this site's domain to `experimental.serverActions.allowedOrigins` in the zone's config.

## Getting started

You need Node.js 20+ and a (free) Supabase project.

```bash
git clone https://github.com/<your-user>/playground-site.git
cd playground-site
npm install
cp .env.example .env.local   # fill in the values, see below
```

### Supabase

1. Create a project on supabase.com.
2. Link it and apply the migrations:
   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push --remote --include-seed
   ```
3. In **Authentication → URL Configuration**, set the Site URL and add `http://localhost:3000/**` to the redirect URLs.
4. Copy the project URL and keys from **Project Settings → API Keys** into `.env.local`:

   | Variable | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | publishable (anon) key |
   | `SUPABASE_SERVICE_ROLE_KEY` | secret key. Server only, optional; needed for deleting accounts and banning users |
   | `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` locally, the real URL in production |
   | `PLAYGROUND_ZONES` | optional, see [Projects from other repos](#projects-from-other-repos-multi-zones) |
   | `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | optional, enables push reminders, see [Push notifications](#push-notifications) |
   | `CRON_SECRET` | random string that protects the cron endpoints |

5. Start the dev server and sign up:
   ```bash
   npm run dev
   ```
6. Make your account an admin by running this in the Supabase SQL editor:
   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   ```

Supabase's built-in email sender is heavily rate limited. For anything beyond local testing, set up custom SMTP (e.g. Resend, which has a free tier) under **Authentication → Emails → SMTP Settings**. Otherwise confirmation emails won't arrive.

If you have Docker, you can also run Supabase locally with `npm run db:start` and `npm run db:reset` instead of using a hosted project.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | start the dev server |
| `npm run build` | production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |
| `npm test` | unit tests |
| `npm run test:db` | run the migrations and RLS tests against an in-memory Postgres (no Docker needed) |
| `npm run db:push` | apply new migrations to the linked Supabase project |
| `npm run db:types` | regenerate `src/lib/database.types.ts` from the linked project |

## Deployment

The site is deployed on Vercel:

1. Import the repo in Vercel.
2. Add the same environment variables as in `.env.local`, with `NEXT_PUBLIC_SITE_URL` set to the production URL.
3. Add the production URL to the Supabase redirect URLs (`https://<domain>/**`) and set it as the Site URL.

### Push notifications

The maintenance app can send a daily push reminder (Web Push, no third-party service needed):

1. Generate keys once: `npx web-push generate-vapid-keys`.
2. Add `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:you@example.com`), `CRON_SECRET` and `SUPABASE_SERVICE_ROLE_KEY` to the Vercel project and redeploy.
3. `vercel.json` registers a daily cron job (`/api/cron/maintenance-reminders`, 07:00 UTC). On the Hobby plan it runs once a day, sometime within that hour.
4. In the app, tap **Notify me** on each device. On iPhone this only works after *Share → Add to Home Screen* (iOS 16.4+); Android works in the browser.

Each user gets at most one grouped notification per day: when an item enters its reminder window, on the due day, when it becomes overdue, and then weekly while it stays overdue.

### GitHub Actions

- **CI** runs lint, typecheck, tests and a build on every push and PR.
- **Keep alive** pings `/api/health` twice a week, because free Supabase projects get paused after a week of inactivity. Needs the `SITE_URL` repository variable.
- **Backup** dumps the database weekly and stores it as a workflow artifact, since the free plan has no backups. Needs the `SUPABASE_DB_URL` repository secret (the session pooler connection string from Supabase → Connect).

## Security notes

- RLS is enabled on every table. The frontend checks are only for UX; the database is what actually enforces access.
- Admin pages and server actions always check the admin role on the server.
- The service role key is only used server-side (`src/lib/supabase/admin.ts`).
- Invite links are single-use, tied to the invited email and expire after 14 days.
- Banned users lose access immediately, not only after their session expires.

## Roadmap

- [x] CV page + editor
- [x] Playground with per-project access control
- [x] Todo app
- [x] Projects from other repos (multi-zones)
- [x] Maintenance countdown with push reminders
- [ ] More playground projects
- [ ] Custom domain
- [ ] Image optimization for covers
