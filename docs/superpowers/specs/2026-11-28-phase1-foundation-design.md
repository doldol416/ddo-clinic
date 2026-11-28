# Phase 1 — Foundation: Design

Date: 2026-11-28 · For: Dr. Dale U. Ocampo · Source: `SPEC.md` (Build phases → 1. Foundation)

## Intent and why

DDO Clinic System will hold patient records for DDO Healthcare Clinic. Before any patient
data exists, the app needs a safe base: an installable app in the clinic's look, connected
to the cloud database, where each person logs in with their own account and the
**database itself** decides what each role may see. Every later phase (patients, queue,
consult, billing, offline) builds on this. Dr. Ocampo is a first-time builder and will
maintain the app himself with Claude Code, so the base must be simple to understand.

## Goals

- A Next.js + React + TypeScript app, styled with Tailwind CSS + shadcn/ui in the clinic
  theme (teal #127D78, deep green-black #132E2D, leaf green #5BAA47, mint #DDF1EA;
  Montserrat headings, Inter body), with the DDO logo.
- Installable as an app (PWA) on Android, iPhone, Windows and Mac: app name, icon, theme
  colour. (Real offline work is Phase 5.)
- Connected to a Supabase project `ddo-clinic` (Singapore region) in the existing
  "DDO Healthcare Clinic" organization.
- Email + password login. Each user has a personal account: Dr. Ocampo (admin),
  Dr. Mavinta (doctor), one front-desk staff (staff).
- Roles stored in a `profiles` table and enforced with row-level security (RLS).
- Screens: login page, home page ("Welcome, <name>" + role), log-out button, and an
  admin-only page that shows that role checks work on screen too.
- Saved in a GitHub repository and deployed to Vercel; tested on the phone and both laptops.

## Non-goals (later phases)

Patients, queue, consult, printing, billing, calendar, reports, offline sync, the
"add user" admin screen, two-step login, auto-lock, audit log.

## Anti-goals (would be a failure even if it "works")

- Roles checked only on screen, not in the database.
- Anyone on the internet can create an account (public sign-up must be **off**).
- The Supabase secret / service-role key placed in the app code, the browser or GitHub.
- A user able to change their own role.

## Constraints

- Builder is a beginner on Windows 11 (PowerShell). Node 26, npm 11 and Git are installed;
  the GitHub CLI and the Supabase CLI are not. Use `npx supabase` (no install) and the
  GitHub / Vercel websites.
- Supabase Free plan while building.
- Data Privacy Act (RA 10173): personal logins, database-enforced roles, HTTPS (Vercel).

## Approaches considered (for storing roles)

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | `profiles` table (user → role); RLS policies call helper functions that read it | Easy to see and change on the Supabase website; role changes apply immediately; the most common pattern. A tiny extra lookup per check (no issue at 3 users). |
| B | Role put into the login token by a Supabase "auth hook" | Slightly faster; harder to set up and debug; role change needs re-login. |
| C | Role kept in each user's `app_metadata` | No table, but editing raw JSON on the website is error-prone. |

Dr. Ocampo picked **A**, because it's the easiest to understand and maintain himself.

## Decided

- **Roles:** approach A (above).
- **Login:** email + password, a personal account per person.
- **Accounts created by hand** by Dr. Ocampo on the Supabase website during Phase 1 (the
  in-app user screen comes later with Settings).
- **Database changes saved as migration files** in the project (`supabase/migrations/`),
  applied with `npx supabase db push`.

## Design

**Database**
- `public.user_role` type: `admin`, `doctor`, `staff`.
- `public.profiles`: `id` (= the login user's id, deleted with the user), `full_name`,
  `role` (default `staff`), `created_at`, `updated_at`.
- A trigger creates a profile automatically whenever a login user is created, with role
  `staff` (the least access). Dr. Ocampo then upgrades roles with one SQL line.
- Helper functions for all current and future RLS rules: `app_role()` (the signed-in user's
  role), `is_admin()`, `is_clinician()` (admin or doctor). They are `security definer` with a
  fixed `search_path`, so they can read `profiles` safely.
- RLS on `profiles`: any signed-in user can read profiles (names and roles are needed for
  queue and printouts); only admin can update; nobody can insert or delete through the app
  (only the trigger inserts).
- Later phases will reuse `is_clinician()` to block staff from clinical tables.

**Supabase settings**
- Public sign-ups off; minimum password length 12 with letters + numbers + symbols.
- Use the newer "publishable" key in the app; never the secret key.

**App**
- `@supabase/ssr` for login sessions, with a request-time guard (`proxy.ts` in Next.js 16;
  `middleware.ts` in older versions) that sends anyone not logged in to `/login`.
- Pages: `/login`, `/` (home), `/admin` (admins only; others see "Not allowed").
- Large buttons and text, following the staff-friendly rule in the spec.

**Testing**
- Automated tests (Vitest) for small logic pieces (e.g. role labels, which roles may open a
  page).
- An **RLS check script** that logs in as three *test* accounts (one per role) against the
  real Supabase project and proves: everyone can read profiles; staff and doctor cannot
  change any role; admin can. Test account passwords live only in `.env.local` (never in
  GitHub). Delete the test accounts before opening day.
- Manual check after deploying: log in on the phone and both laptops, install as an app.

## Left to the builder (my calls — check while reading)

- Latest stable Next.js (App Router), Tailwind v4, shadcn/ui; fonts via `next/font`.
- App manifest from Next.js built-in `app/manifest.ts`; a minimal service worker only so the
  app is installable (no offline caching yet).
- App icons generated from `logo.png`.
- Test accounts use made-up addresses such as `test-staff@ddoclinic.test`, created with
  "auto confirm".
- GitHub repository name `ddo-clinic`, **private**.
