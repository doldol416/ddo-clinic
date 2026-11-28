# DDO Healthcare Clinic System — Build Spec

Nov 28, 2026 · Dr. Dale U. Ocampo

## Overview

DDO Clinic System is a cloud-based, installable web app (PWA) for DDO Healthcare Clinic, Ivisan, Capiz. It runs on Android, Windows, iPhone and Mac, keeps working during internet outages, and syncs when the connection returns.

**Users and roles**

| Role | Who | Can do |
| --- | --- | --- |
| Doctor (Admin) | Dr. Dale U. Ocampo | Everything, including settings, user accounts, reports, revenue |
| Doctor | Dr. Krizza Mae Mavinta | Consults, SOAP, prescriptions, requests, referrals, own reports |
| Staff | 1 front-desk staff | Register patients, take photos, book, manage queue, record vitals, record payments. Cannot open SOAP notes, diagnoses or prescriptions |

**Decisions already made**

- Cloud database (no clinic server to maintain), with automatic backups
- Offline mode for outages; one extra phone with mobile data as backup internet
- English only; big, simple screens for staff
- Complies with the Data Privacy Act (RA 10173)
- No laboratory module yet (planned for next year)
- Billing = doctor's professional fee + clinic fee, set per consult; paid by cash, GCash or bank transfer
- Built and maintained by Dr. Ocampo using Claude Code

> **Important — YAKAP:** PhilHealth requires every YAKAP clinic to use a *PhilHealth-certified* EMR. A self-built system will not be certified. See the YAKAP section for the plan.

## Architecture and costs

The app lives in the cloud and every device keeps a local copy of what it needs. If the internet drops, staff and doctors keep working on that copy, and it syncs once the connection is back.

**Tech stack (use these)**

| Layer | Choice | Why |
| --- | --- | --- |
| App | Next.js + React + TypeScript, installable PWA | One codebase for Android, Windows, iPhone, Mac |
| Look | Tailwind CSS + shadcn/ui, clinic colours | Clean, large-button screens |
| Database, login, photos | Supabase (Postgres, Auth, private Storage) | Role-based security built in |
| Offline | Service worker + IndexedDB (Dexie) with an outbox that syncs on reconnect | Works through outages |
| Hosting | Vercel | Free tier, automatic deploys from GitHub |
| Printing | Browser print with A4 / short (letter) CSS | Works with the clinic printer, no extra software |

**Offline rules**

- Each device caches today's queue, appointments and recently seen patients.
- New patients, vitals, SOAP notes, prescriptions and payments made offline are saved on the device and sent when online. A banner shows "Offline — X changes waiting to sync".
- Printing works offline.
- Reports and full patient search need internet.
- Photos taken offline upload automatically later.

**Hardware**

- 2 laptops: doctors' consult screens (one has no battery and stays on the UPS)
- Extra phone: staff device for registration, queue and patient photos; also the backup mobile hotspot
- UPS for the laptop and Wi-Fi router; solar later
- Existing printer (A4 and short)

**Monthly costs**

| Item | Cost | When |
| --- | --- | --- |
| Supabase Free | ₱0 | While building and testing |
| Supabase Pro | US$25 (~₱1,450) | From opening day: daily backups, no auto-pause |
| Vercel Hobby | ₱0 | Upgrade only if needed |
| Domain name (optional) | ~₱1,000–2,000 per year | Optional |

**Backups:** Supabase Pro daily backups, plus a weekly automatic export to Google Drive.

## Modules and features

Seven modules. Build order: Patients, Queue and printing first; then Billing, Calendar, Reports and Dashboard.

**1. Dashboard**

- Today: patients waiting, in consult and done; today's collections by payment method
- Staff sees the queue summary only; doctors see their own numbers; admin sees everything

**2. Calendar**

- Book appointments by doctor, date and time slot
- Mark a booking as Arrived to send it straight into the queue
- Block days off (e.g. hospital duty days)

**3. Queue**

- One queue per doctor, with priority numbers (rules below)
- Status: Waiting → Vitals done → In consult → For billing → Done (or No-show / Cancelled)
- Doctor taps **Call next**; staff can move a patient to the other doctor
- Large, readable view for a waiting-area TV or phone (optional)

**4. Patients**

- Registration: name, sex, birthday (age computed), address, contact number, civil status, occupation, emergency contact, PhilHealth number and membership type, allergies
- **Patient photo**: taken with the phone or laptop camera at registration, retaken any time; stored privately, shown on the chart and queue so the doctor can confirm identity
- Data-privacy consent captured at registration (checkbox plus signature on screen)
- History: past medical, surgical, family, social, OB-GYN, immunizations, current meds
- Each visit: chief complaint, vitals (BP, HR, RR, temp, SpO2, weight, height, BMI auto), SOAP note, diagnoses (ICD-10 search), plan
- Prescriptions: drug search from the clinic's own list, dose, frequency, duration, quantity; prints on the Rx template; repeat a previous prescription with one tap
- Requests: lab and imaging requests to outside labs (free text plus common-test checklist)
- Referral letters: (a) for hospital admission, (b) to a co-doctor or specialist; auto-filled from the latest visit
- Medical certificate
- Records: upload outside lab results, ECGs and photos of documents into the patient's file
- Timeline view of all visits

**5. Billing**

- Per visit: professional fee + clinic fee, typed at checkout (no fixed price list); optional discount (Senior/PWD) and notes
- Payment method: Cash, GCash, Bank transfer, with reference number for GCash/bank
- Status: Unpaid, Partially paid, Paid
- Prints an acknowledgement slip (not an official receipt)
- End-of-day cash count summary

**6. Reports** (filter by date range and doctor; export to Excel/PDF)

- Census: patients per day, new vs returning, by age group and sex
- Top chief complaints and top diagnoses (ICD-10)
- Revenue: professional fees vs clinic fees, by payment method
- Queue stats: average waiting time, no-shows

**7. Profile and settings**

- Doctor profile: name, specialty, PRC, PTR, S2, PhilHealth accreditation number, signature image (all used on printouts)
- Clinic settings: name, address, contact, logo, clinic hours, queue rules
- User accounts and roles (admin only)
- Audit log: who viewed or changed what, and when

> **Billing note:** official receipts come from the clinic's BIR-registered receipts. The app's slip must say "This is not an official receipt".

## Queue rules and clinic hours

Order: urgent first, then priority patients, then everyone else by arrival time, with booked patients slotted in at their appointment time.

**Queue numbers**

- Format: doctor initial + number, restarting daily (e.g. D-001 for Dr. Dale, K-001 for Dr. Krizza)
- Priority patients get a **P** prefix (e.g. D-P01) and a coloured tag

**Order of calling**

1. **Urgent**: staff or doctor flags it (e.g. very high BP, difficulty breathing). Always goes to the top; the doctor's screen shows an alert.
2. **Priority**: senior citizens (60+, auto-detected from birthday), PWDs, and pregnant women. Ahead of regular patients.
3. **Booked**: an appointment that arrives within 15 minutes of its slot goes next at that slot time. Arriving late means waiting as a walk-in.
4. **Walk-ins**: first come, first served.

**Other rules**

- Called 3 times with no answer → moved to the end of the line; after 30 minutes → No-show
- Walk-in cut-off: 30 minutes before closing (editable)
- Maximum patients per doctor per day: optional, editable
- Staff can reorder the queue only with a required reason, which is logged

**Clinic hours** — editable in Settings; ask Dr. Ocampo for the values.

| Day | Opens | Closes | Doctor on duty |
| --- | --- | --- | --- |
| Monday–Friday | | | |
| Saturday | | | |
| Sunday / holidays | Closed | | |

Appointment slot length: 15 minutes by default (editable).

## Print templates

Every printout shares one header and footer in the clinic's teal-and-leaf theme. Doctor details (PRC, PTR, S2, signature) fill in automatically from the doctor's profile.

**Theme (from the DDO logo, `logo.png` in this folder — copy it to `public/logo.png`)**

| Use | Colour | Hex |
| --- | --- | --- |
| Primary (cross, headings, header bar) | Teal | #127D78 |
| Text, "DDO" wordmark | Deep green-black | #132E2D |
| Accent (leaf, highlights) | Leaf green | #5BAA47 |
| Backgrounds, table stripes | Mint | #DDF1EA |

Font: Montserrat (headings) and Inter (body).

**Shared header**: logo at left; "DDO Healthcare Clinic" in teal; address (Ivisan, Capiz), contact number, clinic hours; a thin teal line below.

**Shared footer**: doctor's signature image, **name, MD**, specialty, PRC No., PTR No., S2 No. (S2 on prescriptions only); a mint band with the date printed and a page number.

| Template | Paper | Contents |
| --- | --- | --- |
| Prescription | Half of short (5.5×8.5 in), two per sheet | Patient name, age, sex, address, date; large Rx symbol in teal; numbered drugs with **generic name** first, brand optional, strength, form, quantity, sig; follow-up date |
| Laboratory / imaging request | Half of short | Patient details, clinical impression, checklist of common tests + "Others", fasting instructions |
| Referral — hospital admission | Short or A4 | To: hospital / ER doctor; reason for referral; brief history, vitals, PE findings, working diagnosis, meds given; urgency |
| Referral — co-doctor / specialist | Short or A4 | To: Dr. ___, specialty; "Respectfully referring…"; summary, question to the specialist; reply slip at the bottom |
| Medical certificate | Half of short or short | Date seen, diagnosis, recommendation (rest days, fit to work or school), purpose |
| Payment acknowledgement slip | Half of short | Visit date, PF + clinic fee, discount, total, method + reference number, "This is not an official receipt" |
| Queue slip | Small (phone screen or 3×4 in) | Queue number, doctor, time in |

> Regulated (dangerous) drugs still need the official DDB prescription form; the app's Rx shows the S2 number but does not replace it.

## Diagnoses (ICD-10) and YAKAP

Diagnoses use WHO ICD-10. Load the **full ICD-10 list** for search, and pin these as one-tap favourites (doctors can add more):

| Code | Diagnosis |
| --- | --- |
| I10 | Essential (primary) hypertension |
| E11.9 | Type 2 diabetes mellitus without complications |
| E78.5 | Hyperlipidaemia, unspecified |
| E66.9 | Obesity, unspecified |
| E03.9 | Hypothyroidism, unspecified |
| E05.9 | Thyrotoxicosis, unspecified |
| I25.9 | Chronic ischaemic heart disease, unspecified |
| I50.9 | Heart failure, unspecified |
| N18.9 | Chronic kidney disease, unspecified |
| D64.9 | Anaemia, unspecified |
| J00 | Acute nasopharyngitis (common cold) |
| J02.9 | Acute pharyngitis, unspecified |
| J06.9 | Acute upper respiratory infection, unspecified |
| J20.9 | Acute bronchitis, unspecified |
| J18.9 | Pneumonia, unspecified |
| J45.9 | Asthma, unspecified |
| J44.9 | COPD, unspecified |
| A16.2 | Tuberculosis of lung, without bacteriological confirmation |
| A09 | Gastroenteritis and colitis of infectious/unspecified origin |
| A01.0 | Typhoid fever |
| A90 | Dengue fever |
| R50.9 | Fever, unspecified |
| K29.7 | Gastritis, unspecified |
| K21.9 | GERD without oesophagitis |
| R10.4 | Other and unspecified abdominal pain |
| N39.0 | Urinary tract infection, site not specified |
| R51 | Headache |
| G43.9 | Migraine, unspecified |
| M54.5 | Low back pain |
| M79.1 | Myalgia |
| M10.9 | Gout, unspecified |
| M19.9 | Arthrosis (osteoarthritis), unspecified |
| L30.9 | Dermatitis, unspecified |
| B35.4 | Tinea corporis |
| L01.0 | Impetigo |
| B01.9 | Varicella without complication |
| H10.9 | Conjunctivitis, unspecified |
| F41.9 | Anxiety disorder, unspecified |
| Z00.0 | General medical examination |
| Z02.7 | Issue of medical certificate |

**YAKAP readiness:** PhilHealth YAKAP clinics must use a PhilHealth-certified EMR, which this app will not be. Build patient and visit records with the fields YAKAP collects (PhilHealth ID, membership category, first patient encounter details, vitals, ICD-10 diagnoses) and include a CSV export, so data can move to a certified EMR later.

## Data privacy (RA 10173) — must be built in

- Personal login for each user (no shared accounts), strong passwords, optional two-step login for doctors
- Role-based access enforced in the database (Supabase row-level security), not only hidden on screen; staff can never read clinical notes, diagnoses or prescriptions
- Patient photos and uploaded files in a private storage bucket, opened only through short-lived signed links
- Consent checkbox and signature at registration, with date and privacy notice version
- Audit log of every view, edit, print and export of a patient record
- Auto-lock after 10 minutes idle; local device data cleared on logout
- HTTPS only; daily backups plus a tested restore
- Patient can request a copy (PDF of full chart) and corrections
- Admin can sign out a lost device remotely

## Build phases

1. **Foundation:** Next.js PWA, Tailwind, shadcn/ui, clinic theme; Supabase connection; login with three roles (admin doctor, doctor, staff) and row-level security.
2. **Patients and queue:** registration with camera photo and consent signature, patient search, queue with the rules above. Staff screens very simple, large buttons.
3. **Consult:** vitals, history, SOAP, ICD-10 search with favourites, prescriptions, requests, referral letters, medical certificate, all printing on the templates above.
4. **Billing, calendar, dashboard.**
5. **Offline, reports, backups:** IndexedDB outbox + sync banner, reports with Excel/PDF export, audit log, auto-lock, weekly backup export. Test with the internet turned off.

Deploy to Vercel after each phase and test on a phone and both laptops before starting the next.
