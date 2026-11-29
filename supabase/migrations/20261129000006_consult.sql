-- Phase 3: doctors (incl. cover doctors), patient history, consults, consult documents
-- (prescriptions, requests, referrals, certificates), clinic drug list, ICD-10 favourites.
-- Everything clinical is readable ONLY by admin/doctor (private.is_clinician()).

-- A shared account (the guest-doctor login used by all cover doctors).
alter table public.profiles add column is_shared boolean not null default false;

-- ---------- Doctors (printed on prescriptions etc.) ----------
create table public.doctors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id),   -- personal login; null for cover doctors
  is_cover boolean not null default false,          -- picked from the guest-doctor login
  active boolean not null default true,
  full_name text not null check (length(trim(full_name)) > 0),  -- e.g. "Dale U. Ocampo"
  specialty text,
  prc_no text,
  ptr_no text,
  s2_no text,
  philhealth_accreditation text,
  signature_path text check (signature_path is null or signature_path ~ '^signatures/[0-9a-f-]{36}/signature-[0-9]+\.png$'),
  professional_fee numeric(10, 2) check (professional_fee is null or professional_fee >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.doctors enable row level security;
create policy "Clinic users can read doctors" on public.doctors for select to authenticated
  using ((select private.app_role()) is not null);
create policy "Admin adds doctors; a doctor adds their own" on public.doctors for insert to authenticated
  with check ((select private.is_admin()) or (user_id = (select auth.uid()) and (select private.is_clinician())));
create policy "Admin edits doctors; a doctor edits their own" on public.doctors for update to authenticated
  using ((select private.is_admin()) or user_id = (select auth.uid()))
  with check ((select private.is_admin()) or user_id = (select auth.uid()));
revoke all on public.doctors from anon;
grant select, insert, update on public.doctors to authenticated;

-- Private bucket for clinic files (doctor signatures).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('clinic-files', 'clinic-files', false, 2097152, array['image/png']);
create policy "Clinic users can read clinic files" on storage.objects for select to authenticated
  using (bucket_id = 'clinic-files' and (select private.app_role()) is not null);
create policy "Doctors can add signature files" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'clinic-files' and (select private.is_clinician())
    and name ~ '^signatures/[0-9a-f-]{36}/signature-[0-9]+\.png$'
  );

-- ---------- Patient medical history (one per patient) ----------
create table public.patient_histories (
  patient_id uuid primary key references public.patients (id),
  past_medical text,
  surgical text,
  family text,
  social text,
  ob_gyn text,
  immunizations text,
  current_meds text,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) default auth.uid()
);

-- ---------- Consult (one per visit) ----------
create table public.consults (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null unique references public.visits (id),
  patient_id uuid not null references public.patients (id),
  doctor_id uuid references public.doctors (id),
  hpi text,              -- history of present illness
  physical_exam text,
  subjective text,
  objective text,
  assessment text,
  plan text,
  diagnoses jsonb not null default '[]'::jsonb,  -- [{ "code": "J06.9", "name": "…" }]
  follow_up_date date,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) default auth.uid()
);
create index consults_patient_idx on public.consults (patient_id, created_at desc);

-- ---------- Documents made in a consult ----------
create table public.consult_docs (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null references public.visits (id),
  patient_id uuid not null references public.patients (id),
  doctor_id uuid references public.doctors (id),
  kind text not null check (kind in ('rx', 'request', 'referral_hospital', 'referral_specialist', 'certificate')),
  content jsonb not null,
  voided boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid(),
  updated_at timestamptz not null default now()
);
create index consult_docs_patient_idx on public.consult_docs (patient_id, created_at desc);
create index consult_docs_visit_idx on public.consult_docs (visit_id);

-- ---------- Clinic drug list and ICD-10 favourites ----------
create table public.drugs (
  id uuid primary key default gen_random_uuid(),
  generic_name text not null,
  brand_name text,
  strength text,
  form text,
  default_sig text,
  default_quantity text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (generic_name, strength, form)
);
create table public.icd_favourites (
  code text primary key check (code ~ '^[A-Z][0-9]{2}(\.[0-9A-Z]{1,4})?$'),
  name text not null,
  sort_order int not null default 1000,
  added_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now()
);

-- Clinician-only rules for every clinical table (no delete anywhere).
do $$
declare t text;
begin
  foreach t in array array['patient_histories', 'consults', 'consult_docs', 'drugs', 'icd_favourites'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "Doctors read" on public.%I for select to authenticated using ((select private.is_clinician()))', t);
    execute format('create policy "Doctors add" on public.%I for insert to authenticated with check ((select private.is_clinician()))', t);
    execute format('create policy "Doctors edit" on public.%I for update to authenticated using ((select private.is_clinician())) with check ((select private.is_clinician()))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
  end loop;
end $$;

-- Stamps: who/when, and nobody rewrites history.
create function private.clinical_stamp() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at = now();
  if tg_table_name in ('consults', 'patient_histories') then
    new.updated_by = auth.uid();
  end if;
  if tg_op = 'INSERT' then
    if tg_table_name in ('consults', 'consult_docs') then
      new.created_at = now();
      new.created_by = auth.uid();
    end if;
  else
    if tg_table_name in ('consults', 'consult_docs') then
      new.id = old.id;
      new.visit_id = old.visit_id;
      new.patient_id = old.patient_id;
      new.created_at = old.created_at;
      new.created_by = old.created_by;
    end if;
    if tg_table_name = 'consult_docs' then
      new.kind = old.kind;
    end if;
  end if;
  return new;
end;
$$;
create trigger consults_stamp before insert or update on public.consults for each row execute function private.clinical_stamp();
create trigger consult_docs_stamp before insert or update on public.consult_docs for each row execute function private.clinical_stamp();
create trigger patient_histories_stamp before insert or update on public.patient_histories for each row execute function private.clinical_stamp();
create trigger doctors_stamp before update on public.doctors for each row execute function private.set_updated_at();

-- ICD-10 favourites from SPEC.md
insert into public.icd_favourites (code, name, sort_order) values
  ('I10', 'Essential (primary) hypertension', 1),
  ('E11.9', 'Type 2 diabetes mellitus without complications', 2),
  ('E78.5', 'Hyperlipidaemia, unspecified', 3),
  ('E66.9', 'Obesity, unspecified', 4),
  ('E03.9', 'Hypothyroidism, unspecified', 5),
  ('E05.9', 'Thyrotoxicosis, unspecified', 6),
  ('I25.9', 'Chronic ischaemic heart disease, unspecified', 7),
  ('I50.9', 'Heart failure, unspecified', 8),
  ('N18.9', 'Chronic kidney disease, unspecified', 9),
  ('D64.9', 'Anaemia, unspecified', 10),
  ('J00', 'Acute nasopharyngitis (common cold)', 11),
  ('J02.9', 'Acute pharyngitis, unspecified', 12),
  ('J06.9', 'Acute upper respiratory infection, unspecified', 13),
  ('J20.9', 'Acute bronchitis, unspecified', 14),
  ('J18.9', 'Pneumonia, unspecified', 15),
  ('J45.9', 'Asthma, unspecified', 16),
  ('J44.9', 'COPD, unspecified', 17),
  ('A16.2', 'Tuberculosis of lung, without bacteriological confirmation', 18),
  ('A09', 'Gastroenteritis and colitis of infectious/unspecified origin', 19),
  ('A01.0', 'Typhoid fever', 20),
  ('A90', 'Dengue fever', 21),
  ('R50.9', 'Fever, unspecified', 22),
  ('K29.7', 'Gastritis, unspecified', 23),
  ('K21.9', 'GERD without oesophagitis', 24),
  ('R10.4', 'Other and unspecified abdominal pain', 25),
  ('N39.0', 'Urinary tract infection, site not specified', 26),
  ('R51', 'Headache', 27),
  ('G43.9', 'Migraine, unspecified', 28),
  ('M54.5', 'Low back pain', 29),
  ('M79.1', 'Myalgia', 30),
  ('M10.9', 'Gout, unspecified', 31),
  ('M19.9', 'Arthrosis (osteoarthritis), unspecified', 32),
  ('L30.9', 'Dermatitis, unspecified', 33),
  ('B35.4', 'Tinea corporis', 34),
  ('L01.0', 'Impetigo', 35),
  ('B01.9', 'Varicella without complication', 36),
  ('H10.9', 'Conjunctivitis, unspecified', 37),
  ('F41.9', 'Anxiety disorder, unspecified', 38),
  ('Z00.0', 'General medical examination', 39),
  ('Z02.7', 'Issue of medical certificate', 40);
