-- Phase 2A: patient records and private patient files (photos, signatures).

-- Clinic chart numbers: DDO-000001, DDO-000002, ...
create sequence public.patient_no_seq;

create table public.patients (
  id uuid primary key default gen_random_uuid(),
  patient_no text not null unique
    default ('DDO-' || lpad(nextval('public.patient_no_seq')::text, 6, '0')),

  -- Name (Philippine order)
  last_name text not null check (length(trim(last_name)) > 0),
  first_name text not null check (length(trim(first_name)) > 0),
  middle_name text,
  suffix text,

  sex text not null check (sex in ('Male', 'Female')),
  birthdate date not null check (birthdate <= current_date),
  civil_status text,
  occupation text,

  address text,
  contact_number text,

  emergency_name text,
  emergency_relationship text,
  emergency_contact text,

  philhealth_no text,
  philhealth_type text,

  allergies text,

  photo_path text,

  -- Data-privacy consent (RA 10173)
  consent_status text not null default 'missing' check (consent_status in ('missing', 'signed', 'declined')),
  consent_signer_name text,
  consent_signer_relationship text,
  consent_signature_path text,
  consent_notice_version text,
  consent_at timestamptz,

  -- One lower-case text to search in (name, chart number, phone)
  search_text text generated always as (
    lower(
      coalesce(last_name, '') || ' ' || coalesce(first_name, '') || ' ' || coalesce(middle_name, '') || ' ' ||
      coalesce(suffix, '') || ' ' || coalesce(patient_no, '') || ' ' || coalesce(contact_number, '')
    )
  ) stored,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid(),
  updated_by uuid references auth.users (id) default auth.uid()
);

create index patients_last_first_birth_idx on public.patients (lower(last_name), lower(first_name), birthdate);
create index patients_updated_at_idx on public.patients (updated_at desc);

alter table public.patients enable row level security;

-- Anyone with a clinic role (admin, doctor, staff) may register, read and update.
-- No delete policy and no delete grant: medical records are kept.
create policy "Clinic users can read patients"
  on public.patients for select to authenticated
  using ((select private.app_role()) is not null);

create policy "Clinic users can register patients"
  on public.patients for insert to authenticated
  with check ((select private.app_role()) is not null);

create policy "Clinic users can update patients"
  on public.patients for update to authenticated
  using ((select private.app_role()) is not null)
  with check ((select private.app_role()) is not null);

revoke all on public.patients from anon;
grant select, insert, update on public.patients to authenticated;
grant usage on sequence public.patient_no_seq to authenticated;

-- Keep updated_at / updated_by current, and never let anyone fake who created a record.
create function private.patients_stamp() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at = now();
  new.updated_by = auth.uid();
  if tg_op = 'INSERT' then
    new.created_by = auth.uid();
    new.created_at = now();
  else
    new.created_by = old.created_by;
    new.created_at = old.created_at;
    new.patient_no = old.patient_no;
  end if;
  return new;
end;
$$;

create trigger patients_stamp
  before insert or update on public.patients
  for each row execute function private.patients_stamp();

-- Private bucket for patient photos, signatures and (in 2B) scanned results.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('patient-files', 'patient-files', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

-- Clinic users may add files and read them (signed links). Nobody may change or delete
-- them through the app: a retaken photo is a new file.
create policy "Clinic users can read patient files"
  on storage.objects for select to authenticated
  using (bucket_id = 'patient-files' and (select private.app_role()) is not null);

create policy "Clinic users can add patient files"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'patient-files' and (select private.app_role()) is not null);
