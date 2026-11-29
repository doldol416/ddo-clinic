# Before opening day — checklist

Things to do before the first real patient is registered.

## Supabase
- [ ] Upgrade to **Pro** (daily backups, no auto-pause).
- [ ] Turn on **leaked password protection** (Authentication → Attack Protection; Pro only).
- [ ] Confirm **Allow new users to sign up** is still **off**.
- [x] (done 29 Nov 2026) Delete the three test accounts `test-admin@`, `test-doctor@`, `test-staff@ddoclinic.test`
      (Authentication → Users). Keep `ddostaff123@` and `guestdoctor@`.
- [x] (done 29 Nov 2026 — all test data, test audit entries; numbers restarted) Remove the test patients and restart chart numbers at DDO-000001 (SQL Editor):

```sql
-- Test patients created by the automatic checks and the browser tests
-- (the app itself can never delete patients; the SQL Editor can)
-- remove everything recorded for the test patients, then the patients
with t as (select id from public.patients where last_name in ('ZZ-RLS-TEST', 'ZZ-TEST'))
  delete from public.queue_log where visit_id in (select v.id from public.visits v join t on v.patient_id = t.id);
delete from public.payments where bill_id in (select b.id from public.bills b join public.patients p on p.id = b.patient_id where p.last_name in ('ZZ-RLS-TEST', 'ZZ-TEST'));
delete from public.bills where patient_id in (select id from public.patients where last_name in ('ZZ-RLS-TEST', 'ZZ-TEST'));
delete from public.appointments where patient_id in (select id from public.patients where last_name in ('ZZ-RLS-TEST', 'ZZ-TEST')) or name like 'ZZ-RLS-TEST%';
delete from public.consult_docs where patient_id in (select id from public.patients where last_name in ('ZZ-RLS-TEST', 'ZZ-TEST'));
delete from public.consults where patient_id in (select id from public.patients where last_name in ('ZZ-RLS-TEST', 'ZZ-TEST'));
delete from public.patient_histories where patient_id in (select id from public.patients where last_name in ('ZZ-RLS-TEST', 'ZZ-TEST'));
delete from public.visit_files where patient_id in (select id from public.patients where last_name in ('ZZ-RLS-TEST', 'ZZ-TEST'));
delete from public.visits where patient_id in (select id from public.patients where last_name in ('ZZ-RLS-TEST', 'ZZ-TEST'));
delete from public.patients where last_name in ('ZZ-RLS-TEST', 'ZZ-TEST');
alter sequence public.patient_no_seq restart with 1;
alter sequence public.slip_no_seq restart with 1;
```

  Their files stay in Storage → `patient-files` → `patients/…`; delete those folders there too.
  After this, `npm run test:rls` will create one test patient again — so run it before the
  clean-up, not after (or repeat the clean-up).

Note: the automatic security checks (`npm run test:rls`) need the three test accounts. They are
deleted now; to run the checks again, re-create them, then repeat the clean-up afterwards.

## Test doctor
- [x] (done 29 Nov 2026) Settings → Doctors: untick Active on "ZZ Test Admin" (made by the automatic tests), or delete it in SQL Editor
      after deleting the test patients: `delete from public.consult_docs where patient_id in (...)`, then consults, then the doctor.

## Accounts
- [x] Real accounts made for Dr. Ocampo (admin), Dr. Mavinta (doctor), staff, guest doctor.
- [ ] **Offboarding** (a staff member or relief doctor leaves): do **not** delete the account
      (their records point to it). In SQL Editor:
      `update public.profiles set active = false where id = (select id from auth.users where email = '<email>');`
      They can no longer open anything. For the shared guest-doctor account, change its password instead.

## Privacy
- [ ] Dr. Ocampo has approved the privacy notice text (`src/lib/patients/privacy-notice.ts`).
