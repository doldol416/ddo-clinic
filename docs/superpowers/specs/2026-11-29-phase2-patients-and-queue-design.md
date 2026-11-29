# Phase 2 — Patients and Queue: Design

Date: 2026-11-29 · For: Dr. Dale U. Ocampo · Source: `SPEC.md` (Build phases → 2), plus the
brainstorming conversation of 2026-11-29 · Builds on: Phase 1 (`2026-11-28-phase1-foundation-design.md`)

## Intent and why

The front desk needs to check patients in from opening day: register them once (with photo
and privacy consent), find them again on later visits, record today's reason for consult and
vitals, and put them in line for the doctor. Doctors need a live line they can call from. This
is the first phase that stores **patient personal data**, so privacy rules apply from the
first row.

## How the clinic actually runs (from Dr. Ocampo)

- **One consult room, doctors in shifts** (usually Dr. Dale 8–12, Dr. Krizza 1–5; cover
  doctors on days both are away). Only one doctor consults at a time.
- **A normal visit:** walk in → register at front desk (forms, details, consent) → reason for
  consult (chief complaint) → vitals → outside lab/diagnostic results scanned in if the patient
  brought any → *record complete* → wait in line → doctor calls → consult (history, PE,
  diagnosis, prints) → doctor sets PF + clinic fee → patient pays at front desk (cash, GCash,
  card) → staff issues the BIR paper receipt → discharged.
- **Returning patients** do not fill in forms again. Staff find them and add today's visit.
  Each visit has its own chief complaint, vitals, results (and later SOAP, prescriptions), all
  kept under the patient's page.
- **Clinic hours must be editable.**

## Reference app

Dr. Ocampo asked to pattern the app on **SeriousMD** (a Filipino clinic EMR doctors here already
know), plus his own SPEC features. Borrow its *workflow and layout patterns*, never its name,
branding, artwork or text:
- a **patient list** as the main working screen → tap a patient → **chart** with the visit
  timeline (newest first);
- a queue with a big **Now Serving / Call next** action, reorder, skip-late and "mark as seen";
- a simple secretary (front-desk) view focused on check-in and the line.
Where SeriousMD and SPEC.md differ, SPEC.md and this document win (e.g. one clinic queue,
priority/urgent rules, RLS-enforced roles).

**Layout model (Dr. Ocampo's own mock-up, artifact F9ycYE9qbmMkqtoewAbVRK, 2026-11-29):** "just like
this, easy and manageable". A dark green-black **left sidebar** (bottom bar on phones) with
Dashboard, Patients, Queue (later Calendar, Billing, Reports, Profile); a **Patients** page with
search box + **Register patient** button and a table (patient no., name, age/sex, phone,
address, last visit); clicking a row opens the **chart**: back link, big name, "patient no. ·
age/sex · Allergies in red", buttons (Edit details, Add to queue, later New consult), and
**tabs** (Summary, Visits, later Labs, Prescriptions, Requests, Billing). Summary = Details card
+ Medical background card + recent visits. Queue = three columns Waiting / In consult / Done
with a teal **Now serving** card. Use SPEC fonts/colours (Montserrat/Inter, #127D78 etc.), not
the mock-up's. Dr. Ocampo will review the built screens and comment, rather than answer more
questions up front.

## Split (chosen: approach B)

| | Approach | Trade-off |
|---|---|---|
| A | All of Phase 2 in one go | One deploy/test round; nothing usable until all is done; biggest single change for a beginner to check |
| **B (chosen)** | **2A Patients**, then **2B Visit intake + queue**, each with its own plan, deploy and device test | Smaller, checkable steps; 2A is useful alone (staff can pre-enter patients); registration problems caught before the queue builds on it |
| C | Queue first | Quick to demo, but a queue needs registered patients → rework |

Dr. Ocampo picked **B**.

## Changes from SPEC.md (agreed in conversation)

- **One clinic queue, not one per doctor** (one room, doctors in shifts). Numbers **001, 002…**
  restarting daily; priority **P-01, P-02…**. The SPEC's D-/K- prefixes and "move patient to
  the other doctor" are dropped. Whoever is on duty taps **Call next**; patients waiting at a
  shift change simply stay in line.
- **Vitals and scanned/uploaded outside results move from Phase 3 into Phase 2 (2B)**, because
  staff do them before the queue.
- **Card** added as a payment method (for Phase 4 billing; nothing to build now).
- The **booked-patient** queue rule waits for the Calendar (Phase 4); until then every arrival
  is a walk-in.

## Goals

**2A — Patients**
- Register a patient with the SPEC fields: name, sex, birthday (age computed), address,
  contact number, civil status, occupation, emergency contact (name, relationship, number),
  PhilHealth number and membership type, allergies.
- Patient photo from the phone camera (and laptop webcam), retakeable any time.
- Data-privacy consent at registration: checkbox + on-screen signature, saved with the date and
  the privacy-notice version. Asked again only if the notice version changes.
- A privacy notice (RA 10173) shown at consent. Drafted by the builder, **approved by
  Dr. Ocampo before 2A goes live.**
- Patient search (any signed-in role) for returning patients.
- Patient page: details, photo, allergies prominent, consent status, and a visit list
  (empty until 2B).
- Edit patient details (staff and doctors).

**2B — Visit intake and queue**
- Start today's visit for a patient: chief complaint (staff), vitals (BP, HR, RR, temp, SpO2,
  weight, height, BMI auto), upload outside results (photos/PDF) into the visit.
- Queue number given at **registration/check-in time** (fair arrival order). A patient becomes
  **Ready** once vitals are saved; only Ready patients can be called.
- Calling order: **Urgent** (flag by staff or doctor; top of the line; alert on the doctor's
  screen) → **Priority** (60+ auto from birthday, PWD, pregnant; ticked at check-in) →
  everyone else by arrival time.
- Status: Waiting → Ready (vitals done) → In consult → For billing → Done, or No-show /
  Cancelled.
- **Call next** for the doctor; called 3 times with no answer → end of line; 30 minutes after
  the first call with no answer → No-show.
- Staff can reorder only with a typed reason, which is saved.
- Walk-in cut-off 30 minutes before closing (warning, staff can still override with a reason).
- **Clinic hours** page (admin only): open days, open/close time, walk-in cut-off minutes,
  optional max patients per day. Defaults: Monday–Saturday 8:00–17:00, cut-off 30 min.
- Live updates: the doctor's laptop and the staff phone see queue changes without refreshing.
- The visit records **which doctor called the patient**. (For the shared guest-doctor account,
  the "Which doctor are you?" picker is Phase 3.)

## Non-goals (later phases)

SOAP/history/PE/diagnosis/prescriptions and prints (Phase 3); billing, calendar/booked rule,
dashboard (Phase 4); offline mode, audit log of views, auto-lock, reports (Phase 5); a TV
display of the queue (optional, later); deleting patients in the app.

## Anti-goals (failure even if it "works")

- Patient photos, signatures or uploaded results reachable by a public link or by anyone not
  signed in. They live in a **private** bucket, opened only through short-lived signed links.
- Staff able to read anything clinical. (Phase 2 holds no SOAP/diagnosis/Rx yet; 2B's chief
  complaint, vitals and uploaded outside results are **staff-entered intake data** and staff
  may see them. Phase 3 clinical tables must use `private.is_clinician()`.)
- Patient records protected only on screen. Every new table has RLS; tests prove it like
  Phase 1's `tests/rls`.
- A visitor who is not signed in able to read or write any patient data.
- Duplicate charts for the same person created silently.

## Constraints

- Builds on Phase 1: Next.js 16 (App Router, `cacheComponents` → session reads behind
  `<Suspense>`, `await connection()` before Supabase calls in server components), Supabase with
  approach-A roles (`profiles`, `private.app_role/is_admin/is_clinician`), migrations via
  `npx.cmd supabase db push --remote`. New Supabase tables need explicit `grant`s (Phase 1
  finding).
- Builder is a beginner on Windows (PowerShell needs `npx.cmd` / `npm.cmd`).
- Staff device is a phone: big buttons, large text, few fields per screen, works one-handed.
- Supabase Free while building; Storage counts toward the free quota → resize photos before
  upload.
- Data Privacy Act (RA 10173).
- Deploy to Vercel and test on the phone and both laptops after 2A and again after 2B.

## Decided

- Split B (above). Single clinic queue and numbering (above). Vitals + uploads in 2B.
- Returning patients: search → confirm/update details → new visit. No re-registration.
- Consent once per patient; re-asked only when the privacy-notice version changes.
- Patient page holds all visits (timeline grows in later phases).
- Clinic hours editable by admin; defaults Mon–Sat 8:00–17:00.
- Accounts in use: personal accounts for Dr. Ocampo (admin) and Dr. Krizza Mae Mavinta
  (doctor); `ddostaff123@ddoclinic.test` (staff); shared `guestdoctor@ddoclinic.test` (doctor)
  for all cover doctors, with a "Which doctor are you?" picker planned for Phase 3.

## Left to the builder (my calls — check while reading)

- **Name fields** in Philippine order: last name, first name, middle name, suffix (Jr., III).
  Required: last name, first name, sex, birthday. Everything else optional so registration is
  never blocked; contact number recommended.
- **Duplicate check:** on save, if a patient with the same last name + first name + birthday
  exists, show them and ask "Same person?" before creating a new chart.
- **Patient number:** each chart gets a short clinic number (e.g. `DDO-000123`) for paper
  files.
- **Search:** by name (any part, any order), contact number, or patient number; results show
  photo, full name, age and birthday so staff can pick the right person.
- **PhilHealth membership type:** a simple list (Member / Dependent / Non-member, plus category
  e.g. Employed, Self-earning, Indigent, Senior citizen, Sponsored, Lifetime) — editable later.
- **Photos:** taken with `<input type="file" accept="image/*" capture>` (opens the phone camera;
  laptop shows file/webcam choice), resized in the browser to about 800 px before upload;
  stored in a private Supabase Storage bucket `patient-files`, path `patients/<id>/...`;
  shown through signed URLs of a few minutes. Storage access rules: signed-in staff/doctor/admin
  only.
- **Signature:** a finger/mouse drawing pad saved as a PNG in the same private bucket.
- **Who can do what:** all three roles can register, search, view and edit patients;
  nobody can delete through the app (records must be kept); `created_by`/`updated_by` and
  timestamps on patient rows (a first step toward the Phase 5 audit log).
- **Privacy notice:** a short plain-English notice (what is collected, why, who sees it, how
  long kept, patient rights, contact). Stored with a version label (e.g. `v1-2026-11`).
- **Live queue (2B):** Supabase Realtime on the queue table; ordering computed in one place
  (a database view or function) so every screen agrees.
- **Queue number timing (2B):** issued when today's visit is started (check-in), restarting at
  001 each clinic day (Asia/Manila time).
- **Consent timing (recommended, accepted by default 2026-11-29):** a patient can be saved
  without a signature; the chart shows a red **Consent missing** tag and check-in asks for it.
  Status values: missing / signed / declined (declined still allows treatment — RA 10173 allows
  processing health data for medical treatment).
- **Urgent before vitals (recommended, accepted by default):** Urgent patients can be called
  without vitals; everyone else must be Ready.
- **Minors / patients who can't sign:** the consent stores signer name and relationship
  ("Self", "Parent", "Guardian", other). A parent or guardian signs for minors.
- **Ending a visit in 2B (before Phase 3/4 exist):** the doctor taps **Done with consult** →
  For billing; staff tap **Paid / Done** → Done. Phase 4 replaces the second step with real
  billing.
- **No answer:** the doctor's screen has a **No answer** button that counts calls. On the 3rd,
  the patient moves to the end of their group's line (urgent/priority status kept). 30 minutes
  after the first call with no answer, the patient shows as **No-show** (decided by time when
  the queue is read; no background job). Staff can bring a no-show back if they return.
- **Manual reorder:** staff move a patient up/down only inside their own group (urgent,
  priority, regular), with a reason. The move is saved as a position that overrides arrival
  time inside the group. A new urgent patient still goes on top.
- **Clinic hours:** one row per weekday (open?, opens, closes), so Saturday can differ. Holiday
  and one-off closures come later with the Calendar (Phase 4).
- **Visits still open at closing:** they stay on their own date; each day's queue only shows
  that day's visits. Staff see a short "unfinished from earlier days" list to close them
  (Done / No-show / Cancelled).
- **Tests:** unit tests for pure logic (age from birthday, priority detection, queue ordering,
  BMI, duplicate matching, name search); RLS tests extended for every new table and the
  storage bucket (logged-out cannot read; roles behave as above).
