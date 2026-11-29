-- Hardening after the full review: doctor identity, signatures, money races,
-- duplicate check-ins, document integrity, audit-log integrity.

-- ---------- Doctor identity (no one can pose as another doctor) ----------
create unique index doctors_prc_unique on public.doctors (lower(trim(prc_no))) where prc_no is not null and trim(prc_no) <> '';
create unique index doctors_name_unique on public.doctors (lower(trim(full_name)));

create function private.my_doctor_id() returns uuid
language sql stable security definer set search_path = ''
as $$ select id from public.doctors where user_id = (select auth.uid()) $$;
grant execute on function private.my_doctor_id() to authenticated;

create function private.doctors_guard() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if not private.is_admin() then
    -- a doctor may only manage their own personal row
    if tg_op = 'INSERT' then
      new.user_id = auth.uid();
      new.is_cover = false;
      new.active = true;
    else
      new.user_id = old.user_id;
      new.is_cover = old.is_cover;
      new.active = old.active;
    end if;
  end if;
  -- a signature must be this doctor's own file
  if new.signature_path is not null and new.signature_path not like ('signatures/' || new.id::text || '/%') then
    raise exception 'Invalid signature file.' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger doctors_guard before insert or update on public.doctors for each row execute function private.doctors_guard();

-- Signatures: only doctors/admin can see them; a doctor uploads only into their own folder.
drop policy "Clinic users can read clinic files" on storage.objects;
create policy "Doctors can read clinic files" on storage.objects for select to authenticated
  using (bucket_id = 'clinic-files' and (select private.is_clinician()));
drop policy "Doctors can add signature files" on storage.objects;
create policy "Doctors can add signature files" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'clinic-files'
    and (select private.is_clinician())
    and name ~ '^signatures/[0-9a-f-]{36}/signature-[0-9]+\.png$'
    and ((select private.is_admin()) or name like ('signatures/' || (select private.my_doctor_id())::text || '/%'))
  );

-- ---------- Money ----------
-- Payments can never add up to more than the bill (safe against double taps / two devices).
create function private.payments_within_total() returns trigger
language plpgsql set search_path = ''
as $$
declare
  bill_total numeric;
  paid numeric;
begin
  select total into bill_total from public.bills where id = new.bill_id for update;
  select coalesce(sum(amount), 0) into paid from public.payments where bill_id = new.bill_id and not voided;
  if paid + new.amount > bill_total + 0.005 then
    raise exception 'This payment is more than the balance (already paid ₱%).', paid using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger payments_within_total before insert on public.payments for each row execute function private.payments_within_total();

-- A bill's total can't go below what has been paid (cancel the payment first).
create function private.bills_not_below_paid() returns trigger
language plpgsql set search_path = ''
as $$
declare paid numeric;
begin
  select coalesce(sum(amount), 0) into paid from public.payments where bill_id = new.id and not voided;
  if new.total + 0.005 < paid then
    raise exception 'The total can''t be less than what was already paid (₱%). Cancel the payment first.', paid using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger bills_not_below_paid before update on public.bills for each row execute function private.bills_not_below_paid();

-- Who cancelled a payment, and when.
alter table public.payments add column voided_at timestamptz, add column voided_by uuid references auth.users (id);
create or replace function private.billing_stamp() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_table_name = 'bills' then
    new.updated_at = now();
    new.updated_by = auth.uid();
    if tg_op = 'INSERT' then
      new.created_at = now();
      new.created_by = auth.uid();
      new.slip_no = nextval('public.slip_no_seq');
    else
      new.id = old.id; new.visit_id = old.visit_id; new.patient_id = old.patient_id;
      new.created_at = old.created_at; new.created_by = old.created_by; new.slip_no = old.slip_no;
    end if;
  elsif tg_table_name = 'payments' then
    if tg_op = 'INSERT' then
      new.paid_at = now();
      new.pay_date = private.manila_today();
      new.received_by = auth.uid();
      new.voided = false;
      new.void_reason = null;
      new.voided_at = null;
      new.voided_by = null;
    else
      new.id = old.id; new.bill_id = old.bill_id; new.amount = old.amount; new.method = old.method;
      new.reference = old.reference; new.paid_at = old.paid_at; new.pay_date = old.pay_date; new.received_by = old.received_by;
      if old.voided then
        new.voided = true; new.void_reason = old.void_reason; new.voided_at = old.voided_at; new.voided_by = old.voided_by;
      elsif new.voided then
        if new.void_reason is null or length(trim(new.void_reason)) = 0 then
          raise exception 'Type why the payment is cancelled.' using errcode = '23514';
        end if;
        new.voided_at = now();
        new.voided_by = auth.uid();
      else
        new.void_reason = null;
      end if;
    end if;
  elsif tg_table_name = 'appointments' then
    new.updated_at = now();
    if tg_op = 'UPDATE' then new.id = old.id; new.created_at = old.created_at; new.created_by = old.created_by; end if;
  end if;
  return new;
end;
$$;

-- ---------- Queue ----------
-- One open visit per patient per day (double taps can't create two queue numbers).
create unique index visits_one_open_per_day on public.visits (patient_id, visit_date)
  where status in ('waiting', 'ready', 'in_consult');
-- ---------- Clinical documents ----------
-- Cancelling a document is one-way; the author of a consult/document stays the author.
create function private.clinical_integrity() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_table_name = 'consult_docs' then
    if old.voided then new.voided = true; end if;
    new.content = old.content;            -- printed documents are never rewritten: cancel and re-issue
  end if;
  if old.doctor_id is not null then new.doctor_id = old.doctor_id; end if;
  return new;
end;
$$;
create trigger consult_docs_integrity before update on public.consult_docs for each row execute function private.clinical_integrity();
create trigger consults_integrity before update on public.consults for each row execute function private.clinical_integrity();

-- ---------- Audit log integrity ----------
create function private.audit_guard() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.at = now();
  -- the app may only add views, prints and exports; creates/edits come from database triggers
  if current_user = 'authenticated' and new.action not in ('view', 'print', 'export') then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger audit_guard before insert on public.audit_log for each row execute function private.audit_guard();

-- Audit doctors and accounts too, and show money changes on bills.
create or replace function private.audit_change() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  n jsonb := to_jsonb(new);
  o jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  ent text;
  pid uuid;
  info text;
begin
  ent := case tg_table_name
    when 'patients' then 'patient'
    when 'visits' then 'visit'
    when 'consults' then 'consult'
    when 'consult_docs' then 'document'
    when 'patient_histories' then 'history'
    when 'bills' then 'bill'
    when 'payments' then 'payment'
    when 'doctors' then 'doctor'
    when 'profiles' then 'account'
    else tg_table_name
  end;

  if tg_table_name = 'patients' then
    pid := (n ->> 'id')::uuid;
  elsif tg_table_name = 'payments' then
    select b.patient_id into pid from public.bills b where b.id = (n ->> 'bill_id')::uuid;
  elsif tg_table_name in ('doctors', 'profiles') then
    pid := null;
  else
    pid := (n ->> 'patient_id')::uuid;
  end if;

  if tg_table_name = 'visits' and tg_op = 'UPDATE' and (n ->> 'status') is distinct from (o ->> 'status') then
    info := 'status: ' || (o ->> 'status') || ' → ' || (n ->> 'status');
  elsif tg_table_name = 'payments' and tg_op = 'UPDATE' and (n ->> 'voided')::boolean and not coalesce((o ->> 'voided')::boolean, false) then
    info := 'payment ₱' || (n ->> 'amount') || ' cancelled: ' || coalesce(n ->> 'void_reason', '');
  elsif tg_table_name = 'payments' and tg_op = 'INSERT' then
    info := 'payment ₱' || (n ->> 'amount') || ' ' || (n ->> 'method');
  elsif tg_table_name = 'bills' then
    info := 'total ₱' || coalesce(o ->> 'total', '0') || ' → ₱' || (n ->> 'total');
  elsif tg_table_name = 'consult_docs' then
    info := (n ->> 'kind') || case when (n ->> 'voided')::boolean then ' (cancelled)' else '' end;
  elsif tg_table_name = 'doctors' then
    info := 'Dr. ' || (n ->> 'full_name') || ' PRC ' || coalesce(n ->> 'prc_no', '—');
  elsif tg_table_name = 'profiles' then
    info := coalesce(n ->> 'full_name', '') || ' role ' || (n ->> 'role') || case when (n ->> 'active')::boolean then '' else ' (inactive)' end;
  end if;

  insert into public.audit_log (user_id, action, entity, entity_id, patient_id, details)
  values (auth.uid(), case when tg_op = 'INSERT' then 'create' else 'edit' end, ent, coalesce(n ->> 'id', n ->> 'patient_id'), pid, info);
  return new;
end;
$$;
create trigger doctors_audit after insert or update on public.doctors for each row execute function private.audit_change();
create trigger profiles_audit after update on public.profiles for each row execute function private.audit_change();
