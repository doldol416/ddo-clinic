# Phase 1 — Foundation: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An installable clinic app in the DDO colours where Dr. Ocampo, Dr. Mavinta and the staff each log in with their own account, and the database itself enforces who is admin, doctor or staff.

**Architecture:** A Next.js web app (hosted on Vercel) talks to a Supabase project (database + login). Each user's role lives in a `profiles` table; database security rules (row-level security, "RLS") read that table through small helper functions that every later phase will reuse.

**Tech Stack:** Next.js (App Router) + React + TypeScript, Tailwind CSS v4, shadcn/ui, Supabase (`@supabase/supabase-js`, `@supabase/ssr`), Vitest, Vercel, GitHub.

**Spec:** `SPEC.md` (section "Build phases → 1. Foundation") and the approved design `docs/superpowers/specs/2026-11-28-phase1-foundation-design.md`.

---

## How to read this plan (for Dr. Ocampo)

- The plan has **8 tasks**. Do them in order. Each task ends with something you can see or test, and a **commit**. A commit is a saved snapshot of the project in Git, so you can always go back.
- Every task starts with **"In simple words"**, which explains what the task is for.
- Steps marked **(You)** happen on a website (Supabase, GitHub, Vercel) and need you to click. Claude can do all the other steps, or guide you through them.
- Commands go in **PowerShell**, inside the folder `C:\Users\ocamp\Desktop\ddo-clinic`.
- **Never share or commit** the file `.env.local`. It holds keys and test passwords.

**Words you'll see**

| Word | Meaning |
|---|---|
| Next.js | The tool that builds the app's screens |
| Supabase | The cloud service that stores the data and handles logins |
| RLS (row-level security) | Rules inside the database that decide who may read or change each row. They protect data even if someone bypasses the screens |
| Migration | A saved file of database changes, so the database can be rebuilt exactly |
| Commit / push | Save a snapshot in Git / upload it to GitHub |
| Deploy | Put the app online (Vercel) |
| PWA | A website that can be installed like an app |

---

## Global Constraints

- Theme colours: Teal `#127D78` (primary), Deep green-black `#132E2D` (text), Leaf green `#5BAA47` (accent), Mint `#DDF1EA` (backgrounds).
- Fonts: Montserrat (headings), Inter (body).
- App name: "DDO Healthcare Clinic", short name "DDO Clinic". English only.
- Big, simple screens: buttons and inputs at least 48 px tall, body text at least 18 px.
- Roles are exactly `admin`, `doctor`, `staff`. A new account starts as `staff`.
- Public sign-up is **off**. The Supabase secret (service-role) key is **never** used in the app, put in `.env.local` or committed.
- Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` go to Vercel.
- Supabase project `ddo-clinic`, region Singapore, in the "DDO Healthcare Clinic" organization, Free plan.
- Passwords: minimum 12 characters, with lowercase, uppercase, digits and symbols.
- GitHub repository `ddo-clinic`, **private**.

## Review Focus

1. **Internet drops while logging in.** The user sees "Could not log in. Check your internet and try again.", not a crash or a raw error. Test in Task 6.
2. **Email typed with capitals or spaces** (e.g. `" Staff@Clinic.com "`). Login still works. Test in Task 6.
3. **Logged-out visit to `/` or `/admin`**, or an expired session. The user is sent to `/login`. Static files (manifest, icons, service worker) are still reachable, or the app can't install. Test in Task 5.
4. **Account whose profile row is missing.** The home page says the account has no role yet, and the user gets no admin access. Nothing crashes. Test in Task 7.
5. **Staff or doctor trying to make themselves admin through a direct database call** (for example, from the browser console). The database refuses. Test in Task 4.

---

## File map

| File | Job |
|---|---|
| `src/app/layout.tsx` | Fonts, page title, service-worker registration |
| `src/app/globals.css` | Clinic colours for Tailwind / shadcn |
| `src/app/manifest.ts` | Makes the app installable (name, icons, colours) |
| `public/sw.js` | Minimal service worker (install only; offline comes in Phase 5) |
| `public/logo.png`, `public/icons/*` | Logo and app icons |
| `scripts/make-icons.mjs` | Makes the icons from `logo.png` |
| `supabase/migrations/20261129000001_profiles_and_roles.sql` | Roles, profiles table, helpers, security rules |
| `src/lib/supabase/client.ts` / `server.ts` / `session.ts` | Connections to Supabase (browser / server / session refresh) |
| `src/proxy.ts` | Sends logged-out visitors to `/login` |
| `src/lib/auth/paths.ts` | Which addresses are public |
| `src/lib/auth/roles.ts` | Role names and who may open what |
| `src/lib/auth/login-helpers.ts` | Cleaning emails, friendly error messages |
| `src/lib/auth/profile.ts` | Reads the signed-in user's profile |
| `src/app/login/page.tsx`, `src/app/login/actions.ts` | Login screen and log-in / log-out actions |
| `src/app/page.tsx` | Home ("Welcome, …") |
| `src/app/admin/page.tsx` | Admin-only page |
| `tests/unit/*.test.ts` | Fast tests of the small logic pieces |
| `tests/rls/rls.test.ts` | Logs in as each test account and proves the database rules |
| `.env.example` | List of settings needed (no real values) |

---

### Task 1: Create the app with the clinic look

**In simple words:** We create the empty app, start Git so every change is saved, and paint it in the DDO colours and fonts. At the end you open it in your browser and see a teal button with the logo.

**Files:**
- Create: the whole Next.js project in the current folder, `public/logo.png`, `src/app/globals.css` (edit), `src/app/layout.tsx` (edit), `src/app/page.tsx` (temporary preview)

**Interfaces:**
- Produces: shadcn components `Button`, `Input`, `Label`, `Card` in `src/components/ui/`; CSS colour tokens `primary` (teal), `foreground` (deep green-black), `accent` (leaf green), `muted`/`secondary` (mint); CSS font variables `--font-heading` (Montserrat), `--font-sans` (Inter).

- [ ] **Step 1: Make room for the app installer.** `create-next-app` refuses to run in a folder with unrelated files. Move them aside for now:

```powershell
Move-Item SPEC.md, PLAN.md, logo.png docs\
```

- [ ] **Step 2: Create the app.** Answer "No" to any extra questions not covered by these options.

```powershell
npx create-next-app@latest . --typescript --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm
```

Expected: ends with "Success! Created ddo-clinic".

- [ ] **Step 3: Put the files back and copy the logo.**

```powershell
Move-Item docs\SPEC.md, docs\PLAN.md .
Move-Item docs\logo.png .
Copy-Item logo.png public\logo.png
```

- [ ] **Step 4: Start Git and save the first snapshot.**

```powershell
git init
git add -A
git commit -m "chore: create Next.js app"
```

- [ ] **Step 5: Add shadcn/ui** (pick "Neutral" as the base colour if asked), then the four components:

```powershell
npx shadcn@latest init
npx shadcn@latest add button input label card
```

- [ ] **Step 6: Apply the clinic theme.**
  - In `src/app/globals.css`, set these shadcn variables in `:root`:
    - `--primary: #127D78`, `--primary-foreground: #ffffff`
    - `--foreground: #132E2D`
    - `--accent: #5BAA47`, `--accent-foreground: #ffffff`
    - `--secondary` and `--muted`: `#DDF1EA`
    - `--ring: #127D78`
    - `--radius: 0.75rem`
  - Set the body text size to `18px`.
  - In `src/app/layout.tsx`, load `Montserrat` and `Inter` with `next/font/google`, as the CSS variables `--font-heading` and `--font-sans`. Apply `font-heading` to `h1`–`h3`.
  - Set the page title to "DDO Healthcare Clinic".
  - In `src/components/ui/button.tsx` and `input.tsx`, make the default size at least `h-12` (48 px) with `text-lg`.

- [ ] **Step 7: Temporary preview page.** Replace `src/app/page.tsx` with: the logo (`/logo.png`, 96 px), an `h1` "DDO Healthcare Clinic", and one `Button` "Test button". Task 7 replaces this page.

- [ ] **Step 8: Look at it.**

```powershell
npm run dev
```

Open http://localhost:3000. Expected: the logo, a dark green-black Montserrat heading and a **teal** 48 px-tall button. Stop the server with `Ctrl+C`.

- [ ] **Step 9: Commit.**

```powershell
git add -A
git commit -m "feat: clinic theme, fonts and shadcn/ui"
```

---

### Task 2: Make the app installable (PWA)

**In simple words:** We give the app a name, an icon and colours, plus a tiny "service worker". Phones and laptops then offer to **install** it like a normal app. It doesn't work offline yet; that's Phase 5.

**Files:**
- Create: `scripts/make-icons.mjs`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/icon-maskable-512.png`, `public/icons/apple-touch-icon.png` (180 px), `src/app/manifest.ts`, `public/sw.js`, `src/components/register-sw.tsx`
- Modify: `src/app/layout.tsx`

**Interfaces:**
- Produces: the manifest at `/manifest.webmanifest`, the service worker at `/sw.js`, icons under `/icons/`. Task 5 must keep these public.

- [ ] **Step 1: Make the icons.** Install the image tool, `npm i -D sharp`. Then write `scripts/make-icons.mjs`. It reads `logo.png` and writes the four icons:
  - 192, 512 and 180 px: the logo centred on white
  - maskable 512 px: the logo at 70 % size on white, so phones can crop it to a circle

  Run:

```powershell
node scripts/make-icons.mjs
```

Expected: four PNG files in `public/icons/`.

- [ ] **Step 2: Write `src/app/manifest.ts`** (Next.js `MetadataRoute.Manifest`) with:
  - `name: "DDO Healthcare Clinic"`, `short_name: "DDO Clinic"`
  - `start_url: "/"`, `display: "standalone"`
  - `background_color: "#ffffff"`, `theme_color: "#127D78"`
  - the three manifest icons (the maskable one with `purpose: "maskable"`)

  In `layout.tsx`, add `appleWebApp: { title: "DDO Clinic" }` and the apple-touch icon to `metadata`. Add `themeColor: "#127D78"` to `viewport`.

- [ ] **Step 3: Write `public/sw.js`.** It has an `install` handler that calls `self.skipWaiting()`, an `activate` handler that calls `self.clients.claim()`, and an empty `fetch` handler. **No caching** in Phase 1.

  Write `src/components/register-sw.tsx`, a `"use client"` component. When the page loads, it runs `navigator.serviceWorker.register("/sw.js")`, but only if `"serviceWorker" in navigator` and only in production builds. Render it in `layout.tsx`.

- [ ] **Step 4: Check that the app can be installed.**

```powershell
npm run build
npm start
```

In Chrome, open http://localhost:3000, press `F12`, then go to **Application → Manifest**.

Expected:
- name "DDO Healthcare Clinic"
- icons shown
- no errors
- under **Service workers**, `sw.js` is "activated"
- an install icon appears at the right end of the address bar

Stop with `Ctrl+C`.

- [ ] **Step 5: Commit.**

```powershell
git add -A
git commit -m "feat: installable PWA (manifest, icons, service worker)"
```

---

### Task 3: Create the Supabase project and connect the app

**In simple words:** We create the clinic's cloud database. We switch off public sign-up so strangers can't make accounts, and set strong-password rules. Then we tell the app where the database is. Finally, the app gets three small "connection" files, one for each place it talks to Supabase from.

**Files:**
- Create: `.env.local` (never committed), `.env.example`, `src/lib/supabase/client.ts`, `src/lib/supabase/server.ts`
- Modify: `.gitignore`

**Interfaces:**
- Produces:
  - `createClient(): SupabaseClient` in `src/lib/supabase/client.ts` (browser, using `createBrowserClient` from `@supabase/ssr`)
  - `createClient(): Promise<SupabaseClient>` in `src/lib/supabase/server.ts` (server, using `createServerClient` with `await cookies()` from `next/headers`)
  - Both read `process.env.NEXT_PUBLIC_SUPABASE_URL` and `process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

- [ ] **Step 1 (You): Create the project.**
  1. At supabase.com, open the organization **DDO Healthcare Clinic** and click **New project**.
  2. Name: `ddo-clinic`. Region: **Southeast Asia (Singapore)**. Plan: Free.
  3. Choose a strong database password and **save it in a password manager**.
  4. Wait until the project says it's ready (about 2 minutes).

- [ ] **Step 2 (You): Lock down sign-ups and passwords.**
  - In **Authentication → Sign In / Providers**: turn **off** "Allow new users to sign up". Leave **Email** enabled.
  - In **Authentication → Sign In / Providers → Email**, or **Policies / Password security** on newer dashboards: set minimum password length to **12** and require "lowercase, uppercase, digits and symbols". Save.

- [ ] **Step 3 (You): Copy the two connection values.**
  - In **Project Settings → API**, or **Connect**: copy the **Project URL**.
  - In **Project Settings → API Keys**: copy the **Publishable key** (starts with `sb_publishable_`).
  - Do **not** copy the secret key.
  - Also note the **project ref**. It's the part of the URL before `.supabase.co`.

- [ ] **Step 4: Create the settings files.**
  - In `.env.local`:

    ```
    NEXT_PUBLIC_SUPABASE_URL=<Project URL>
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<Publishable key>
    ```

  - In `.env.example`: the same two names with empty values, plus the six test names from Task 4 (`TEST_ADMIN_EMAIL`, `TEST_ADMIN_PASSWORD`, `TEST_DOCTOR_EMAIL`, `TEST_DOCTOR_PASSWORD`, `TEST_STAFF_EMAIL`, `TEST_STAFF_PASSWORD`), all empty.
  - Add the line `!.env.example` to `.gitignore` after the existing `.env*` line.

- [ ] **Step 5: Install the Supabase libraries and write the two connection files.**

```powershell
npm i @supabase/supabase-js @supabase/ssr
```

Write `client.ts` and `server.ts` as in the Interfaces block. Follow the current `@supabase/ssr` Next.js guide. In `server.ts`, wrap `setAll` in `try/catch`, because Server Components can't set cookies.

- [ ] **Step 6: Check that the secret stays out of Git.**

```powershell
git status
```

Expected: `.env.example` is listed and `.env.local` is **not**.

```powershell
npm run build
```

Expected: the build succeeds.

- [ ] **Step 7: Commit.**

```powershell
git add -A
git commit -m "feat: connect to Supabase"
```

---

### Task 4: Roles and database security rules

**In simple words:** This is the most important task. We add a `profiles` table to the database that says who is admin, doctor or staff. Every new account automatically starts as "staff", the role with the least access. We add rules so that only the admin can change anyone's role, and nobody can add or delete profiles through the app.

Then we write a **check script** that logs in as three test accounts (one admin, one doctor, one staff) and tries things a bad actor might try, to prove the rules hold. We write the check first, watch it fail, then add the rules and watch it pass.

**Files:**
- Create: `vitest.config.ts`, `tests/rls/rls.test.ts`, `supabase/config.toml` (made by `supabase init`), `supabase/migrations/20261129000001_profiles_and_roles.sql`
- Modify: `package.json` (scripts), `.env.local` (test accounts)

**Interfaces:**
- Consumes: the env values from Task 3.
- Produces for later tasks and phases:
  - type `public.user_role` (`'admin' | 'doctor' | 'staff'`)
  - table `public.profiles (id uuid, full_name text, role user_role, created_at, updated_at)`
  - helpers `private.app_role() → user_role`, `private.is_admin() → boolean`, `private.is_clinician() → boolean` (admin or doctor). **Phase 3 uses `private.is_clinician()` to block staff from clinical tables.**
  - npm scripts: `npm test` (unit tests only), `npm run test:rls` (database checks)

- [ ] **Step 1: Set up the test tool.**

```powershell
npm i -D vitest
```

In `vitest.config.ts`: `test.env = loadEnv("test", process.cwd(), "")` (from `vite`), so `.env.local` values are available, and `test.include = ["tests/**/*.test.ts"]`.

Add these scripts to `package.json`:
- `"test": "vitest run tests/unit"`
- `"test:rls": "vitest run tests/rls"`

- [ ] **Step 2: Write the failing database check `tests/rls/rls.test.ts`.**

  A helper `signInAs(role: "admin" | "doctor" | "staff")` makes a fresh `createClient(URL, PUBLISHABLE_KEY, { auth: { persistSession: false } })`. It signs in with `TEST_<ROLE>_EMAIL` / `TEST_<ROLE>_PASSWORD` and returns `{ client, userId }`. Tests:

```ts
test("logged-out visitor sees no profiles", async () => {
  const anon = createClient(URL, KEY, { auth: { persistSession: false } });
  const { data } = await anon.from("profiles").select("id");
  expect(data ?? []).toHaveLength(0);
});

test.each(["admin", "doctor", "staff"] as const)("%s can read all profiles and sees own role", async (role) => {
  const { client, userId } = await signInAs(role);
  const { data } = await client.from("profiles").select("id, role");
  expect(data!.length).toBeGreaterThanOrEqual(3);
  expect(data!.find((p) => p.id === userId)!.role).toBe(role);
});

test("staff cannot make themselves admin", async () => {
  const { client, userId } = await signInAs("staff");
  const { data } = await client.from("profiles").update({ role: "admin" }).eq("id", userId).select();
  expect(data ?? []).toHaveLength(0);
  const { data: me } = await client.from("profiles").select("role").eq("id", userId).single();
  expect(me!.role).toBe("staff");
});

test("doctor cannot make themselves admin", /* same shape as above with "doctor" */);

test("doctor cannot change the staff member's name or role", /* doctor updates staff's row → 0 rows */);

test("admin can update a profile", async () => {
  // admin changes the test staff's full_name to "RLS check", expects 1 row back,
  // then sets it back to the original name (in a finally block).
});

test("nobody can insert a profile", async () => {
  const { client } = await signInAs("admin");
  const { error } = await client.from("profiles").insert({ id: crypto.randomUUID(), full_name: "x" });
  expect(error).not.toBeNull();
});

test("nobody can delete a profile", async () => {
  const { client } = await signInAs("admin");
  const { data } = await client.from("profiles").delete().neq("id", "00000000-0000-0000-0000-000000000000").select();
  expect(data ?? []).toHaveLength(0);
});

test("public sign-up is switched off", async () => {
  const anon = createClient(URL, KEY, { auth: { persistSession: false } });
  const { error } = await anon.auth.signUp({ email: `signup-${Date.now()}@ddoclinic.test`, password: "Xy9!long-password" });
  expect(error).not.toBeNull();
});
```

- [ ] **Step 3: Run it and watch it fail.**

```powershell
npm run test:rls
```

Expected: FAIL. The table doesn't exist yet, and the test accounts don't exist yet. Only "public sign-up is switched off" passes (from Task 3).

- [ ] **Step 4: Write the migration `supabase/migrations/20261129000001_profiles_and_roles.sql`.** This SQL is the security core, so it's given in full:

```sql
-- Roles
create type public.user_role as enum ('admin', 'doctor', 'staff');

-- One profile per login user
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  role public.user_role not null default 'staff',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
revoke all on public.profiles from anon;

-- Helper functions live in a schema the website API does not expose
create schema if not exists private;
grant usage on schema private to authenticated;

create function private.app_role() returns public.user_role
language sql stable security definer set search_path = ''
as $$ select role from public.profiles where id = (select auth.uid()) $$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(private.app_role() = 'admin', false) $$;

create function private.is_clinician() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(private.app_role() in ('admin', 'doctor'), false) $$;

revoke execute on function private.app_role(), private.is_admin(), private.is_clinician() from public, anon;
grant execute on function private.app_role(), private.is_admin(), private.is_clinician() to authenticated;

-- Rules: everyone signed in may read; only admin may update; no insert/delete policies = blocked
create policy "Signed-in users can read profiles"
  on public.profiles for select to authenticated using (true);

create policy "Only admin can update profiles"
  on public.profiles for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- New login user -> new profile as 'staff'
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Keep updated_at current
create function private.set_updated_at() returns trigger
language plpgsql set search_path = ''
as $$ begin new.updated_at = now(); return new; end; $$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();
```

- [ ] **Step 5: Send the migration to Supabase.** Each command opens the browser or asks for something. `login` asks you to approve in the browser. `link` asks for the **database password** from Task 3.

```powershell
npx supabase init
```

```powershell
npx supabase login
```

```powershell
npx supabase link --project-ref <your project ref>
```

```powershell
npx supabase db push
```

Expected: "Finished supabase db push." In the dashboard, **Table Editor** shows `profiles` with a "RLS enabled" label.

- [ ] **Step 6 (You): Create the three test accounts.**
  1. In **Authentication → Users → Add user → Create new user**, add these accounts, each with a strong password and **Auto Confirm User** ticked:
     - `test-admin@ddoclinic.test`
     - `test-doctor@ddoclinic.test`
     - `test-staff@ddoclinic.test`
  2. Put the emails and passwords in `.env.local` under the six `TEST_…` names.
  3. In **SQL Editor**, run:

```sql
update public.profiles p set role = 'admin',  full_name = 'Test Admin'  from auth.users u where u.id = p.id and u.email = 'test-admin@ddoclinic.test';
update public.profiles p set role = 'doctor', full_name = 'Test Doctor' from auth.users u where u.id = p.id and u.email = 'test-doctor@ddoclinic.test';
update public.profiles p set                  full_name = 'Test Staff'  from auth.users u where u.id = p.id and u.email = 'test-staff@ddoclinic.test';
```

  The SQL Editor runs as the database owner, so it can change roles even though the app can't. **This is how you change roles from now on.**

- [ ] **Step 7: Run the check again.**

```powershell
npm run test:rls
```

Expected: all tests PASS.

- [ ] **Step 8 (You): Ask Supabase for a security check.** Open **Advisors → Security Advisor** in the dashboard. Expected: no errors about `profiles` or RLS.

- [ ] **Step 9: Commit.**

```powershell
git add -A
git commit -m "feat: roles, profiles table and row-level security with checks"
```

---

### Task 5: Keep logged-out visitors out

**In simple words:** We add a "doorman" that runs before every page. Anyone not logged in is sent to the login page. The doorman also keeps the login fresh, so users aren't thrown out randomly. A few files stay open to everyone (the login page, icons, the install file), or the app couldn't be installed.

**Files:**
- Create: `src/lib/auth/paths.ts`, `tests/unit/paths.test.ts`, `src/lib/supabase/session.ts`, `src/proxy.ts`. If `package.json` shows Next.js **15 or older**, use `src/middleware.ts` exporting `middleware` instead.

**Interfaces:**
- Consumes: env values (Task 3); `/manifest.webmanifest`, `/sw.js`, `/icons/*`, `/logo.png` (Task 2).
- Produces:
  - `isPublicPath(pathname: string): boolean` in `paths.ts`
  - `updateSession(request: NextRequest): Promise<NextResponse>` in `session.ts`

- [ ] **Step 1: Write the failing test `tests/unit/paths.test.ts`.**

```ts
test.each(["/login", "/manifest.webmanifest", "/sw.js", "/icons/icon-192.png", "/logo.png"])("%s is public", (p) =>
  expect(isPublicPath(p)).toBe(true));
test.each(["/", "/admin", "/login-something", "/admin/users"])("%s needs login", (p) =>
  expect(isPublicPath(p)).toBe(false));
```

- [ ] **Step 2: Run it.** Run `npm test`. Expected: FAIL, "isPublicPath is not defined" or a missing module.

- [ ] **Step 3: Implement `isPublicPath`.**
  - Exact matches: `/login`, `/manifest.webmanifest`, `/sw.js`, `/logo.png`.
  - Prefix match: `/icons/`.

- [ ] **Step 4: Run it.** Run `npm test`. Expected: PASS.

- [ ] **Step 5: Write `updateSession` and the proxy.**
  - `updateSession` follows the current `@supabase/ssr` Next.js guide. It creates a server client bound to the request and response cookies, then calls `supabase.auth.getClaims()`.
  - If there are no claims and `!isPublicPath(pathname)`, it redirects to `/login`.
  - If there are claims and the path is `/login`, it redirects to `/`.
  - `src/proxy.ts` exports `proxy(request)`, which returns `updateSession(request)`. Its `config.matcher` skips `_next/static`, `_next/image` and `favicon.ico`.

- [ ] **Step 6: Check by hand.** Run `npm run dev`, then open http://localhost:3000 and http://localhost:3000/admin. Expected: both land on `/login`, which shows a 404 until Task 6. Also open http://localhost:3000/manifest.webmanifest. Expected: it loads (not redirected).

- [ ] **Step 7: Commit.**

```powershell
git add -A
git commit -m "feat: redirect logged-out visitors to login"
```

---

### Task 6: Login screen and log-out

**In simple words:** We build the login page: logo, email box, password box and a big teal "Log in" button. If something goes wrong, the user sees a plain-English message, not a technical error. We also add the log-out action.

**Files:**
- Create: `src/lib/auth/login-helpers.ts`, `tests/unit/login-helpers.test.ts`, `src/app/login/page.tsx`, `src/app/login/login-form.tsx`, `src/app/login/actions.ts`

**Interfaces:**
- Consumes: `createClient()` from `src/lib/supabase/server.ts` (Task 3).
- Produces:
  - `normalizeEmail(raw: string): string` and `friendlyAuthError(message: string): string` in `login-helpers.ts`
  - server actions `signIn(prevState: { error: string | null }, formData: FormData): Promise<{ error: string | null }>` and `signOut(): Promise<void>` in `actions.ts`. **Task 7 uses `signOut`.**

- [ ] **Step 1: Write the failing tests `tests/unit/login-helpers.test.ts`.**

```ts
test("email is trimmed and lower-cased", () =>
  expect(normalizeEmail("  Staff@DDOClinic.Test ")).toBe("staff@ddoclinic.test"));
test("wrong password message", () =>
  expect(friendlyAuthError("Invalid login credentials")).toBe("Wrong email or password."));
test("no internet message", () =>
  expect(friendlyAuthError("fetch failed")).toBe("Could not log in. Check your internet and try again."));
test("any other error gets the internet/try-again message", () =>
  expect(friendlyAuthError("something odd")).toBe("Could not log in. Check your internet and try again."));
test("empty fields message", () =>
  expect(friendlyAuthError("missing")).toBe("Please type your email and password."));
```

- [ ] **Step 2: Run them.** Run `npm test`. Expected: FAIL.

- [ ] **Step 3: Implement the two helpers.**
  - `friendlyAuthError` maps `"Invalid login credentials"` to the wrong-password text and `"missing"` to the empty-fields text. Everything else gets the internet text.

- [ ] **Step 4: Run them.** Run `npm test`. Expected: PASS.

- [ ] **Step 5: Write the actions and the page.**
  - **`signIn`:**
    1. Read `email` and `password` from the form.
    2. If either is empty, return `{ error: friendlyAuthError("missing") }`.
    3. Call `supabase.auth.signInWithPassword({ email: normalizeEmail(email), password })`, wrapped in `try/catch` so a network failure becomes `friendlyAuthError("fetch failed")`.
    4. On error, return the friendly message. On success, `redirect("/")`.
  - **`signOut`:** call `supabase.auth.signOut()`, then `redirect("/login")`.
  - **`page.tsx`:** a centred `Card` with the logo (80 px), the heading "DDO Healthcare Clinic" and the subtitle "Log in to continue".
  - **`login-form.tsx`** (`"use client"`, uses `useActionState(signIn, { error: null })`):
    - `Label` + `Input` "Email" (`type="email"`, `autoComplete="username"`)
    - `Label` + `Input` "Password" (`type="password"`, `autoComplete="current-password"`)
    - a full-width `Button` "Log in", which shows "Logging in…" and is disabled while pending
    - the error in red text with `role="alert"`

- [ ] **Step 6: Try it.** Run `npm run dev` and open http://localhost:3000/login. Check:
  - the wrong password shows "Wrong email or password."
  - `TEST-STAFF@ddoclinic.test` (capitals) with the right password goes to `/`
  - Turn Wi-Fi off and try again. Expected: "Could not log in. Check your internet and try again."

- [ ] **Step 7: Commit.**

```powershell
git add -A
git commit -m "feat: login page and log-out action"
```

---

### Task 7: Home page and admin-only page

**In simple words:** After logging in, users see "Welcome, Test Staff" and a badge with their role, plus a big "Log out" button. The admin also sees an "Admin area" button. If anyone else types the admin address, they see "Not allowed". The database is already the real lock (Task 4). This adds the matching sign on the door.

**Files:**
- Create: `src/lib/auth/roles.ts`, `tests/unit/roles.test.ts`, `src/lib/auth/profile.ts`, `src/app/admin/page.tsx`, `src/components/sign-out-button.tsx`
- Modify: `src/app/page.tsx` (replaces the Task 1 preview)

**Interfaces:**
- Consumes: `createClient()` (server, Task 3); `signOut` (Task 6).
- Produces:
  - `type Role = "admin" | "doctor" | "staff"`, `roleLabel(role: Role | null): string` and `canOpenAdminPage(role: Role | null): boolean` in `roles.ts`
  - `type Profile = { id: string; fullName: string; role: Role }` and `getCurrentProfile(): Promise<Profile | null>` in `profile.ts`

- [ ] **Step 1: Write the failing tests `tests/unit/roles.test.ts`.**

```ts
test("role labels", () => {
  expect(roleLabel("admin")).toBe("Admin (Doctor)");
  expect(roleLabel("doctor")).toBe("Doctor");
  expect(roleLabel("staff")).toBe("Staff");
  expect(roleLabel(null)).toBe("No role yet");
});
test("only admin opens the admin page", () => {
  expect(canOpenAdminPage("admin")).toBe(true);
  expect(canOpenAdminPage("doctor")).toBe(false);
  expect(canOpenAdminPage("staff")).toBe(false);
  expect(canOpenAdminPage(null)).toBe(false);
});
```

- [ ] **Step 2: Run them.** Run `npm test`. Expected: FAIL.

- [ ] **Step 3: Implement `roleLabel`, `canOpenAdminPage` and `getCurrentProfile`.**
  - `getCurrentProfile` gets the user ID from `supabase.auth.getClaims()` (the `sub` claim), then reads `id, full_name, role` from `profiles` for that ID.
  - It returns `null` if there is no user **or** no profile row. It never throws.

- [ ] **Step 4: Run them.** Run `npm test`. Expected: PASS.

- [ ] **Step 5: Build the pages.**
  - **`src/app/page.tsx`** (server component):
    - a header with the logo and "DDO Healthcare Clinic" in teal
    - "Welcome, {fullName}"
    - a mint badge with `roleLabel(role)`
    - an "Admin area" `Button` linking to `/admin`, shown only when `canOpenAdminPage`
    - a `SignOutButton`: a `<form action={signOut}>` with an outline `Button` "Log out"
    - If `getCurrentProfile()` returns `null`, show: "Your account has no role yet. Please ask Dr. Ocampo to set it up.", plus the Log out button.
  - **`src/app/admin/page.tsx`:**
    - If `!canOpenAdminPage(profile?.role ?? null)`, show "Not allowed — this page is for the admin only." with a "Back to home" button.
    - Otherwise show "Admin area" and the text "User accounts and clinic settings will be added here in a later phase."

- [ ] **Step 6: Try each test account.** Run `npm run dev`. Log in as each account, then go to `/admin`.
  - Admin sees "Admin (Doctor)", the Admin area button, and the admin page.
  - Doctor and staff see their label, no Admin area button, and "Not allowed" at `/admin`.
  - Log out returns to `/login`, and `/` then redirects to `/login`.
  - Phone-sized check: in Chrome DevTools, press `Ctrl+Shift+M` and pick a phone. Buttons are big and nothing is cut off.

- [ ] **Step 7: Run all tests.**

```powershell
npm test
```

```powershell
npm run test:rls
```

```powershell
npm run build
```

Expected: everything passes, and the build succeeds.

- [ ] **Step 8: Commit.**

```powershell
git add -A
git commit -m "feat: home page with role badge and admin-only page"
```

---

### Task 8: Put it online and test on every device

**In simple words:** We upload the project to a private GitHub repository. Vercel then builds the app and gives it a web address, and it rebuilds automatically every time we push changes. Then we create the **real** accounts for you, Dr. Mavinta and the staff, and test on the phone and both laptops.

**Files:**
- Modify: none. This task is settings on GitHub, Vercel and Supabase.

- [ ] **Step 1 (You): Create the GitHub repository.**
  1. At github.com, click **New repository**.
  2. Name: `ddo-clinic`. Choose **Private**. Do **not** add a README or .gitignore.
  3. Click **Create**.
  4. Copy the address shown, e.g. `https://github.com/<you>/ddo-clinic.git`.

- [ ] **Step 2: Upload the project.** The first push may open a browser window to sign in to GitHub.

```powershell
git branch -M main
git remote add origin https://github.com/<you>/ddo-clinic.git
git push -u origin main
```

Expected: the files appear on the GitHub page, and **`.env.local` is not among them**.

- [ ] **Step 3 (You): Create the Vercel project.**
  1. At vercel.com, click **Add New → Project** and import `ddo-clinic` from GitHub.
  2. Under **Environment Variables**, add only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, with the values from `.env.local`.
  3. Click **Deploy**.
  4. Note the address, e.g. `https://ddo-clinic.vercel.app`.

- [ ] **Step 4 (You): Tell Supabase the app's address.** In **Authentication → URL Configuration**, set **Site URL** to the Vercel address. Under **Redirect URLs**, add the Vercel address and `http://localhost:3000`.

- [ ] **Step 5 (You): Create the real accounts.**
  1. In **Authentication → Users → Add user**, create accounts for yourself, Dr. Mavinta and the staff member, with each person's own email and **Auto Confirm User** ticked.
  2. Give each person a temporary strong password and ask them to change it later. Password-change screens come in a later phase. Until then, you reset passwords in the dashboard.
  3. Then, in **SQL Editor**, run (with the real emails):

```sql
update public.profiles p set role = 'admin',  full_name = 'Dr. Dale U. Ocampo'     from auth.users u where u.id = p.id and u.email = '<your email>';
update public.profiles p set role = 'doctor', full_name = 'Dr. Krizza Mae Mavinta' from auth.users u where u.id = p.id and u.email = '<Dr. Mavinta email>';
update public.profiles p set                  full_name = '<staff full name>'      from auth.users u where u.id = p.id and u.email = '<staff email>';
```

- [ ] **Step 6: Test on every device.** Open the Vercel address on each one:

| Device | Check |
|---|---|
| Staff phone (Android) | Log in as staff → "Staff" badge, no Admin button. Chrome menu → **Install app** → the DDO icon is on the home screen and opens without the address bar |
| Laptop 1 | Log in as Dr. Ocampo → "Admin (Doctor)", Admin area opens. Install from the address-bar icon |
| Laptop 2 (on UPS) | Log in as Dr. Mavinta → "Doctor", `/admin` says "Not allowed" |
| Any iPhone (if available) | Safari → Share → **Add to Home Screen** |
| All | Log out works; the page shows teal colours and readable large text |

- [ ] **Step 7: Note what's left for opening day** (no action now):
  - Delete the three `test-…@ddoclinic.test` accounts before real patient data goes in.
  - Upgrade Supabase to Pro (daily backups) from opening day.

**Phase 1 is done when:** every box above is ticked, `npm test` and `npm run test:rls` pass, and the app is installed on the phone and both laptops.
