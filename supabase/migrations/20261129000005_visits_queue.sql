-- Phase 2B: clinic settings, visits (check-in, chief complaint, vitals, queue), result files.

-- Today's date in the clinic's time zone.
create function private.manila_today() returns date
language sql stable set search_path = ''
as $$ select (now() at time zone 'Asia/Manila')::date $$;
grant execute on function private.manila_today() to authenticated;

-- ---------- Clinic settings (one row) ----------
create table public.clinic_settings (
  id int primary key default 1 check (id = 1),
  clinic_name text not null default 'DDO Healthcare Clinic',
  address text not null default 'Ivisan, Capiz',
  contact_number text,
  -- 7 entries, Sunday = 0 … Saturday = 6: { "open": bool, "opens": "08:00", "closes": "17:00" }
  hours jsonb not null default '[
    {"open": false, "opens": "08:00", "closes": "17:00"},
    {"open": true,  "opens": "08:00", "closes": "17:00"},
    {"open": true,  "opens": "08:00", "closes": "17:00"},
    {"open": true,  "opens": "08:00", "closes": "17:00"},
    {"open": true,  "opens": "08:00", "closes": "17:00"},
    {"open": true,  "opens": "08:00", "closes": "17:00"},
    {"open": true,  "opens": "08:00", "closes": "17:00"}
  ]'::jsonb,
  walkin_cutoff_minutes int not null default 30 check (walkin_cutoff_minutes between 0 and 240),
  max_patients_per_day int check (max_patients_per_day is null or max_patients_per_day > 0),
  default_clinic_fee numeric(10, 2) not null default 0 check (default_clinic_fee >= 0),
  default_professional_fee numeric(10, 2) not null default 0 check (default_professional_fee >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) default auth.uid()
);
insert into public.clinic_settings (id) values (1);

alter table public.clinic_settings enable row level security;
create policy "Clinic users can read settings" on public.clinic_settings for select to authenticated
  using ((select private.app_role()) is not null);
create policy "Admin can change settings" on public.clinic_settings for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
revoke all on public.clinic_settings from anon;
grant select, update on public.clinic_settings to authenticated;

-- ---------- Visits ----------
create table public.visits (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id),
  visit_date date not null default private.manila_today(),

  -- Queue
  is_priority boolean not null default false,
  priority_reason text check (priority_reason in ('senior', 'pwd', 'pregnant')),
  urgent boolean not null default false,
  queue_no int not null default 0,
  sort_key double precision not null default extract(epoch from now()),
  status text not null default 'waiting'
    check (status in ('waiting', 'ready', 'in_consult', 'for_billing', 'done', 'no_show', 'cancelled')),
  call_count int not null default 0,
  first_called_at timestamptz,
  called_at timestamptz,
  doctor_id uuid references auth.users (id),
  checked_in_at timestamptz not null default now(),
  finished_at timestamptz,

  -- Intake (front desk)
  chief_complaint text not null check (length(trim(chief_complaint)) > 0),

  -- Vitals
  bp_systolic int check (bp_systolic between 40 and 300),
  bp_diastolic int check (bp_diastolic between 20 and 200),
  heart_rate int check (heart_rate between 20 and 300),
  resp_rate int check (resp_rate between 4 and 80),
  temp_c numeric(4, 1) check (temp_c between 30 and 45),
  spo2 int check (spo2 between 40 and 100),
  weight_kg numeric(5, 1) check (weight_kg between 0.3 and 400),
  height_cm numeric(5, 1) check (height_cm between 20 and 260),
  vitals_at timestamptz,
  vitals_by uuid references auth.users (id),

  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) default auth.uid(),

  unique (visit_date, is_priority, queue_no)
);
create index visits_date_status_idx on public.visits (visit_date, status);
create index visits_patient_idx on public.visits (patient_id, visit_date desc);

alter table public.visits enable row level security;
create policy "Clinic users can read visits" on public.visits for select to authenticated
  using ((select private.app_role()) is not null);
create policy "Clinic users can check patients in" on public.visits for insert to authenticated
  with check ((select private.app_role()) is not null);
create policy "Clinic users can update visits" on public.visits for update to authenticated
  using ((select private.app_role()) is not null) with check ((select private.app_role()) is not null);
revoke all on public.visits from anon;
grant select, insert, update on public.visits to authenticated;

-- Queue numbers (001… regular, P-01… priority) per Manila day, and stamps.
create function private.visits_stamp() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at = now();
  new.updated_by = auth.uid();
  if tg_op = 'INSERT' then
    new.created_at = now();
    new.created_by = auth.uid();
    new.checked_in_at = now();
    new.visit_date = private.manila_today();
    new.status = 'waiting';
    new.call_count = 0;
    new.first_called_at = null;
    new.called_at = null;
    new.doctor_id = null;
    new.is_priority = new.priority_reason is not null;
    perform pg_advisory_xact_lock(hashtext('queue-' || new.visit_date::text || '-' || new.is_priority::text));
    select coalesce(max(v.queue_no), 0) + 1 into new.queue_no
      from public.visits v where v.visit_date = new.visit_date and v.is_priority = new.is_priority;
  else
    new.id = old.id;
    new.patient_id = old.patient_id;
    new.visit_date = old.visit_date;
    new.queue_no = old.queue_no;
    new.created_at = old.created_at;
    new.created_by = old.created_by;
    new.checked_in_at = old.checked_in_at;
    -- priority group can change (e.g. pregnant noticed later) but keeps its number
    new.is_priority = old.is_priority;
  end if;
  if new.vitals_at is distinct from (case when tg_op = 'UPDATE' then old.vitals_at else null end)
     and new.vitals_at is not null then
    new.vitals_at = now();
    new.vitals_by = auth.uid();
  end if;
  if new.status in ('done', 'no_show', 'cancelled')
     and (tg_op = 'INSERT' or old.status not in ('done', 'no_show', 'cancelled')) then
    new.finished_at = now();
  end if;
  return new;
end;
$$;
create trigger visits_stamp before insert or update on public.visits
  for each row execute function private.visits_stamp();

-- ---------- Queue log (reorders, no-answers, recalls): insert-only ----------
create table public.queue_log (
  id bigint generated always as identity primary key,
  visit_id uuid not null references public.visits (id),
  action text not null,
  reason text,
  at timestamptz not null default now(),
  by_user uuid references auth.users (id) default auth.uid()
);
alter table public.queue_log enable row level security;
create policy "Clinic users can read the queue log" on public.queue_log for select to authenticated
  using ((select private.app_role()) is not null);
create policy "Clinic users can add to the queue log" on public.queue_log for insert to authenticated
  with check ((select private.app_role()) is not null and by_user = (select auth.uid()));
revoke all on public.queue_log from anon;
grant select, insert on public.queue_log to authenticated;

-- ---------- Visit files (scanned outside results) ----------
create table public.visit_files (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null references public.visits (id),
  patient_id uuid not null references public.patients (id),
  path text not null unique,
  label text,
  content_type text not null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid(),
  check (path ~ ('^patients/' || patient_id::text || '/result-[0-9]+\.(jpg|png|webp|pdf)$'))
);
create index visit_files_visit_idx on public.visit_files (visit_id);
alter table public.visit_files enable row level security;
create policy "Clinic users can read visit files" on public.visit_files for select to authenticated
  using ((select private.app_role()) is not null);
create policy "Clinic users can add visit files" on public.visit_files for insert to authenticated
  with check ((select private.app_role()) is not null);
revoke all on public.visit_files from anon;
grant select, insert on public.visit_files to authenticated;

-- Live updates for the queue screen (Realtime still applies these RLS rules).
alter publication supabase_realtime add table public.visits;
