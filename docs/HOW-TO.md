# DDO Clinic System — how to use it

Open **https://ddo-clinic.vercel.app** on any phone or laptop. To install it like an app:
Android Chrome → menu → *Install app*; laptop Chrome/Edge → install icon in the address bar;
iPhone Safari → Share → *Add to Home Screen*.

## Adding people (Dr. Ocampo)
1. Supabase dashboard → **Authentication → Users → Add user → Create new user**
   (their email, a temporary password of 12+ characters, tick **Auto Confirm User**).
2. In the app: **Settings → User accounts** → the new person appears as *Staff*.
   Type their name, choose the role (Admin / Doctor / Staff) → **Save**.
3. Doctors: they open **Profile** once and fill in name, specialty, PRC, PTR, S2 and sign.
4. Cover doctors: **Settings → Doctors → Add a cover doctor** (their details + signature).
   Mark the shared login (`guestdoctor@ddoclinic.test`) as *Shared guest-doctor login* in
   **Settings → User accounts**. Cover doctors pick their name when they open a consult.
5. Someone leaves: **Settings → User accounts** → untick **Active** → Save. They can no longer
   open anything. (Never delete — their records point to them.) For the guest login, change
   its password in Supabase. A lost phone: untick Active for that person, change their password,
   then tick Active again.

## A normal day
1. **Front desk:** *Patients* → search. New? **Register patient** (photo, details, consent signature).
   Then **Add to queue** → reason for consult, PWD / pregnant (seniors are automatic), *Urgent* if needed.
   The big queue number appears — tell the patient.
2. **Vitals** on the same screen → the patient becomes *Ready*. Scan outside results with
   *Scan / upload a result*.
3. **Doctor:** *Queue* → **Call next** (urgent first, then priority, then by arrival).
   *No answer* 3 times → end of the line; 30 minutes → no-show.
   **Open consult** → history, SOAP, diagnoses (ICD-10), follow-up → **Save consult**.
   Prescription / lab request / referral / medical certificate → **Save and print**.
   **Done with consult** → the patient goes to billing.
4. **Billing:** the visit's *Billing* section → professional fee + clinic fee (+ others),
   Senior/PWD 20% → **Save fees** → **Record payment** (cash, GCash, bank, card).
   Print the acknowledgement slip and give the BIR official receipt.
5. **End of day:** *Billing* → **Print end-of-day count**.

## Other screens
- **Calendar:** book appointments, mark days off; on the day, *Arrived → add to queue*.
- **Dashboard:** today's numbers (staff: queue; doctors: own fees; admin: everything).
- **Reports** (doctors/admin): census, top complaints/diagnoses, revenue, waiting time; CSV download;
  YAKAP export (admin).
- **Settings → Clinic:** hours, walk-in cut-off, daily limit, usual fees.
- **Settings → Audit log & backup:** who opened/changed/printed what; **Download backup**.
- The app logs out by itself after **10 minutes** without use.

## Clinic decisions (Dr. Ocampo, 29 Nov 2026)

- Staff **may open scanned lab results** they upload (they still cannot see consult notes,
  diagnoses or prescriptions).
- Fee totals stay as built: each doctor's screens show only their own fees; bill records
  themselves are readable by all logged-in clinic accounts.
