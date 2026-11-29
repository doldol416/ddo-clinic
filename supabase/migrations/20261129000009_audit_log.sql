-- Phase 5: audit log (RA 10173) — who viewed, changed, printed or exported what, and when.
create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid references auth.users (id) default auth.uid(),
  action text not null check (action in ('view', 'create', 'edit', 'print', 'export')),
  entity text not null,            -- 'patient', 'visit', 'consult', 'document', 'bill', 'payment', 'report', 'backup'
  entity_id text,
  patient_id uuid,
  details text
);
create index audit_log_at_idx on public.audit_log (at desc);
create index audit_log_patient_idx on public.audit_log (patient_id, at desc);

alter table public.audit_log enable row level security;
-- Anyone at the clinic adds their own entries; only the admin reads them; nobody edits/deletes.
create policy "Clinic users add their own audit entries" on public.audit_log for insert to authenticated
  with check ((select private.app_role()) is not null and user_id = (select auth.uid()));
create policy "Admin reads the audit log" on public.audit_log for select to authenticated
  using ((select private.is_admin()));
revoke all on public.audit_log from anon;
grant select, insert on public.audit_log to authenticated;

-- Changes are logged by the database itself, so they can't be skipped.
create function private.audit_change() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  ent text;
  pid uuid;
begin
  ent := case tg_table_name
    when 'patients' then 'patient'
    when 'visits' then 'visit'
    when 'consults' then 'consult'
    when 'consult_docs' then 'document'
    when 'patient_histories' then 'history'
    when 'bills' then 'bill'
    when 'payments' then 'payment'
  end;
  pid := case tg_table_name
    when 'patients' then new.id
    when 'payments' then (select b.patient_id from public.bills b where b.id = new.bill_id)
    else (to_jsonb(new) ->> 'patient_id')::uuid
  end;
  insert into public.audit_log (user_id, action, entity, entity_id, patient_id, details)
  values (
    auth.uid(),
    case when tg_op = 'INSERT' then 'create' else 'edit' end,
    ent,
    coalesce(to_jsonb(new) ->> 'id', to_jsonb(new) ->> 'patient_id'),
    pid,
    case
      when tg_table_name = 'visits' and tg_op = 'UPDATE' and new.status is distinct from old.status then 'status: ' || old.status || ' → ' || new.status
      when tg_table_name = 'payments' and tg_op = 'UPDATE' and new.voided and not old.voided then 'payment cancelled: ' || coalesce(new.void_reason, '')
      when tg_table_name = 'consult_docs' then new.kind || case when tg_op = 'UPDATE' and new.voided then ' (cancelled)' else '' end
      else null
    end
  );
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['patients', 'visits', 'consults', 'consult_docs', 'patient_histories', 'bills', 'payments'] loop
    execute format('create trigger %I after insert or update on public.%I for each row execute function private.audit_change()', t || '_audit', t);
  end loop;
end $$;
