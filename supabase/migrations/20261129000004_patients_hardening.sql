-- Phase 2A hardening after review: the database itself guards chart numbers,
-- record ids, consent evidence, file paths and the "today" date (Manila time).

-- Chart numbers are only ever issued by the database (no user-chosen numbers).
alter table public.patients alter column patient_no drop default;

-- "Not in the future" is checked in Manila time by the trigger below
-- (the database clock runs in UTC, which is 8 hours behind at midnight).
alter table public.patients drop constraint if exists patients_birthdate_check;

create or replace function private.patients_stamp() returns trigger
language plpgsql set search_path = ''
as $$
declare
  consent_changed boolean;
begin
  if new.birthdate > (now() at time zone 'Asia/Manila')::date then
    raise exception 'The birthday can''t be in the future.' using errcode = '23514';
  end if;

  new.updated_at = now();
  new.updated_by = auth.uid();

  if tg_op = 'INSERT' then
    new.created_by = auth.uid();
    new.created_at = now();
    new.patient_no = 'DDO-' || lpad(nextval('public.patient_no_seq')::text, 6, '0');
    consent_changed = true;
  else
    new.id = old.id;
    new.created_by = old.created_by;
    new.created_at = old.created_at;
    new.patient_no = old.patient_no;
    consent_changed =
      new.consent_status is distinct from old.consent_status
      or new.consent_signature_path is distinct from old.consent_signature_path
      or new.consent_signer_name is distinct from old.consent_signer_name
      or new.consent_signer_relationship is distinct from old.consent_signer_relationship
      or new.consent_notice_version is distinct from old.consent_notice_version
      or new.consent_at is distinct from old.consent_at;
  end if;

  -- Files must be this patient's own, named the way the app names them.
  if new.photo_path is not null
     and new.photo_path !~ ('^patients/' || new.id::text || '/photo-[0-9]+\.jpg$') then
    raise exception 'Invalid photo.' using errcode = '23514';
  end if;

  -- Consent is evidence: the date comes from the database clock, a signature
  -- must be this patient's own file, and only signed consent keeps signer details.
  if consent_changed then
    if new.consent_status = 'signed' then
      if new.consent_signature_path is null
         or new.consent_signature_path !~ ('^patients/' || new.id::text || '/consent-[0-9]+\.png$') then
        raise exception 'A signed consent needs the patient''s signature.' using errcode = '23514';
      end if;
      if new.consent_notice_version is null then
        raise exception 'A signed consent needs the privacy notice version.' using errcode = '23514';
      end if;
    else
      new.consent_signature_path = null;
      new.consent_signer_name = null;
      new.consent_signer_relationship = null;
    end if;
    if new.consent_status = 'missing' then
      new.consent_notice_version = null;
      new.consent_at = null;
    else
      new.consent_at = now();
    end if;
  end if;

  return new;
end;
$$;

-- Files: only inside patients/<record id>/, with app-style names. Still no
-- update or delete: nothing can be overwritten or removed through the app.
drop policy "Clinic users can add patient files" on storage.objects;
create policy "Clinic users can add patient files"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'patient-files'
    and (select private.app_role()) is not null
    and name ~ '^patients/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[a-z]+-[0-9]+\.(jpg|png|webp|pdf)$'
  );

-- Offboarding: switch an account off instead of deleting it (records keep who
-- created them). An inactive account has no role, so it can open nothing.
alter table public.profiles add column active boolean not null default true;

create or replace function private.app_role() returns public.user_role
language sql stable security definer set search_path = ''
as $$ select role from public.profiles where id = (select auth.uid()) and active $$;
