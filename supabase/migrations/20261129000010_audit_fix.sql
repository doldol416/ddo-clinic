-- Fix: the audit trigger must not refer to columns a table doesn't have
-- (read every field through jsonb instead).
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
    else tg_table_name
  end;

  if tg_table_name = 'patients' then
    pid := (n ->> 'id')::uuid;
  elsif tg_table_name = 'payments' then
    select b.patient_id into pid from public.bills b where b.id = (n ->> 'bill_id')::uuid;
  else
    pid := (n ->> 'patient_id')::uuid;
  end if;

  if tg_table_name = 'visits' and tg_op = 'UPDATE' and (n ->> 'status') is distinct from (o ->> 'status') then
    info := 'status: ' || (o ->> 'status') || ' → ' || (n ->> 'status');
  elsif tg_table_name = 'payments' and tg_op = 'UPDATE' and (n ->> 'voided')::boolean and not coalesce((o ->> 'voided')::boolean, false) then
    info := 'payment cancelled: ' || coalesce(n ->> 'void_reason', '');
  elsif tg_table_name = 'consult_docs' then
    info := (n ->> 'kind') || case when (n ->> 'voided')::boolean then ' (cancelled)' else '' end;
  end if;

  insert into public.audit_log (user_id, action, entity, entity_id, patient_id, details)
  values (
    auth.uid(),
    case when tg_op = 'INSERT' then 'create' else 'edit' end,
    ent,
    coalesce(n ->> 'id', n ->> 'patient_id'),
    pid,
    info
  );
  return new;
end;
$$;
