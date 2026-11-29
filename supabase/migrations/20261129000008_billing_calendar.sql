-- Phase 4: billing (PF + clinic fee, discounts, payments) and the appointment calendar.

-- ---------- Bills (one per visit) ----------
create table public.bills (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null unique references public.visits (id),
  patient_id uuid not null references public.patients (id),
  doctor_id uuid references public.doctors (id),          -- whose professional fee
  professional_fee numeric(10, 2) not null default 0 check (professional_fee >= 0),
  clinic_fee numeric(10, 2) not null default 0 check (clinic_fee >= 0),
  other_items jsonb not null default '[]'::jsonb,          -- [{ "desc": "Medical certificate", "amount": 100 }]
  discount_type text not null default 'none' check (discount_type in ('none', 'senior', 'pwd', 'other')),
  discount_amount numeric(10, 2) not null default 0 check (discount_amount >= 0),
  total numeric(10, 2) not null default 0 check (total >= 0),
  notes text,
  slip_no int,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) default auth.uid()
);
create sequence public.slip_no_seq;
create index bills_patient_idx on public.bills (patient_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.bills (id),
  amount numeric(10, 2) not null check (amount > 0),
  method text not null check (method in ('cash', 'gcash', 'bank', 'card')),
  reference text,
  paid_at timestamptz not null default now(),
  pay_date date not null default private.manila_today(),
  received_by uuid references auth.users (id) default auth.uid(),
  voided boolean not null default false,
  void_reason text,
  check (method = 'cash' or method = 'card' or (reference is not null and length(trim(reference)) > 0))
);
create index payments_bill_idx on public.payments (bill_id);
create index payments_date_idx on public.payments (pay_date);

-- ---------- Appointments and days off ----------
create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid references public.patients (id),
  name text,                       -- for someone not registered yet
  contact_number text,
  doctor_id uuid references public.doctors (id),
  appt_date date not null,
  appt_time time not null,
  reason text,
  status text not null default 'booked' check (status in ('booked', 'arrived', 'done', 'cancelled', 'no_show')),
  visit_id uuid references public.visits (id),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid(),
  updated_at timestamptz not null default now(),
  check (patient_id is not null or (name is not null and length(trim(name)) > 0))
);
create index appointments_date_idx on public.appointments (appt_date, appt_time);

create table public.days_off (
  id uuid primary key default gen_random_uuid(),
  off_date date not null,
  doctor_id uuid references public.doctors (id),   -- null = whole clinic closed
  note text,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid()
);
create index days_off_date_idx on public.days_off (off_date);

-- A visit can come from an appointment (booked patients keep their slot time).
alter table public.visits add column appointment_id uuid references public.appointments (id);

-- Everyone at the clinic may read and write these (staff collect payments and book).
do $$
declare t text;
begin
  foreach t in array array['bills', 'payments', 'appointments', 'days_off'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "Clinic users read" on public.%I for select to authenticated using ((select private.app_role()) is not null)', t);
    execute format('create policy "Clinic users add" on public.%I for insert to authenticated with check ((select private.app_role()) is not null)', t);
    execute format('create policy "Clinic users edit" on public.%I for update to authenticated using ((select private.app_role()) is not null) with check ((select private.app_role()) is not null)', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
  end loop;
end $$;
-- Days off can be removed (a mistaken entry); nothing else can be deleted.
create policy "Clinic users remove days off" on public.days_off for delete to authenticated using ((select private.app_role()) is not null);
grant delete on public.days_off to authenticated;
grant usage on sequence public.slip_no_seq to authenticated;

-- Stamps and protections.
create function private.billing_stamp() returns trigger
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
    else
      -- a payment can only be voided (with a reason), never changed
      new.id = old.id; new.bill_id = old.bill_id; new.amount = old.amount; new.method = old.method;
      new.reference = old.reference; new.paid_at = old.paid_at; new.pay_date = old.pay_date; new.received_by = old.received_by;
      if new.voided and (new.void_reason is null or length(trim(new.void_reason)) = 0) then
        raise exception 'Type why the payment is cancelled.' using errcode = '23514';
      end if;
      if old.voided then new.voided = true; new.void_reason = old.void_reason; end if;
    end if;
  elsif tg_table_name = 'appointments' then
    new.updated_at = now();
    if tg_op = 'UPDATE' then new.id = old.id; new.created_at = old.created_at; new.created_by = old.created_by; end if;
  end if;
  return new;
end;
$$;
create trigger bills_stamp before insert or update on public.bills for each row execute function private.billing_stamp();
create trigger payments_stamp before insert or update on public.payments for each row execute function private.billing_stamp();
create trigger appointments_stamp before insert or update on public.appointments for each row execute function private.billing_stamp();

alter publication supabase_realtime add table public.appointments;
