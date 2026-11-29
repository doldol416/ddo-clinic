# Full build — remaining work (automatic mode, from 2026-11-29)

Dr. Ocampo (2026-11-29): "Finish the app, go in automatic mode… incorporate everything… connected
online (Vercel, GitHub, Supabase) so it doesn't depend on this computer." Work straight on `main`,
push after each part so the live site (https://ddo-clinic.vercel.app) updates. Each part:
migration + RLS tests (prove staff can't read clinical data) + unit tests for logic + build.

Patterns: SPEC.md, design docs in docs/superpowers/specs, Dr. Ocampo's mock-up (sidebar; patient
chart with tabs Summary / Visits / Labs / Prescriptions / Requests / Billing; queue in 3 columns
Waiting / In consult / Done with a teal "Now serving" card; dashboard tiles).

## Status
- [x] Phase 1 — login, roles, RLS, PWA (live)
- [x] 2A — patients: register, photo, consent, search, chart, edit (live)
- [x] 2B — visits + queue: check-in (chief complaint, priority, urgent), vitals, result uploads,
      queue screen (Now serving, Call next, No answer, reorder with reason), clinic hours settings
- [ ] 3 — consult: history, SOAP/PE, ICD-10 (favourites + search + custom), prescriptions
      (clinic drug list, repeat last Rx), lab/imaging requests, referrals (hospital, specialist),
      medical certificate, follow-up date; doctor profile (PRC, PTR, S2, specialty, signature);
      cover-doctor picker for the guest account; print templates (Rx half-short, request,
      referral, med cert, slip)
- [ ] 4 — billing (PF + clinic fee, Senior/PWD discount, cash/GCash/bank/card + ref no., status,
      acknowledgement slip "not an official receipt", end-of-day count), calendar (appointments,
      arrived → queue, days off), dashboard (tiles by role)
- [ ] 5 — reports (census, top complaints/diagnoses, revenue, queue stats; CSV export),
      audit log (views/edits/prints/exports of patient records), auto-lock after 10 min idle,
      offline banner, backup export (CSV/JSON download)

## My calls (check later)
- Clinical data in separate tables readable only by `private.is_clinician()` (admin/doctor):
  `consults` (history, SOAP, dx, plan), `prescriptions`, `requests`, `referrals`, `certificates`.
  Intake (`visits`: chief complaint, vitals, queue fields) is readable by staff.
- One clinic queue, numbers 001… / P-01… per Manila day; urgent can be called without vitals.
- ICD-10: favourites from SPEC + doctor-added codes + free text. The full WHO list needs a data
  file; loaded later if a clean public source is found (stated to Dr. Ocampo).
- Full offline sync (IndexedDB outbox) is the riskiest part; built last, after everything else
  works online.
