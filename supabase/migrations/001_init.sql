-- Rent A Car Manager (by Xeon Net) - multi-company backend
-- Data lives on the phone; this database is the login server and the cloud backup/sync.

create extension if not exists pgcrypto;

-- Companies (one row per rent-a-car business that uses the app)
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) >= 2),
  phone text,
  address text,
  active boolean not null default true,
  expires_at date,                       -- null = no expiry
  created_at timestamptz not null default now()
);

-- Xeon Net administrators
create table public.super_admins (
  user_id uuid primary key references auth.users on delete cascade,
  name text not null default 'Xeon Net Admin',
  created_at timestamptz not null default now()
);

-- Users of a company (owner or staff). One user belongs to one company.
create table public.members (
  user_id uuid primary key references auth.users on delete cascade,
  company_id uuid not null references public.companies on delete cascade,
  role text not null check (role in ('owner', 'staff')),
  name text not null,
  email text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index members_company_idx on public.members (company_id);

-- Synced records: cars, bookings, customers. data = the record as stored on the phone.
create table public.records (
  company_id uuid not null references public.companies on delete cascade,
  kind text not null check (kind in ('car', 'booking', 'customer')),
  id text not null,
  data jsonb not null,
  client_u bigint not null,              -- phone time of the last change (ms); newest change wins
  deleted boolean not null default false,
  updated_at timestamptz not null default clock_timestamp(),
  updated_by uuid default auth.uid(),
  primary key (company_id, kind, id)
);
create index records_pull_idx on public.records (company_id, updated_at);

-- Keep the newest change; stamp server time for incremental pulls.
create function public.records_before_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.client_u < old.client_u then
    return null;                          -- an older edit arrived late: ignore it
  end if;
  new.updated_at := clock_timestamp();
  new.updated_by := auth.uid();
  return new;
end $$;
create trigger records_before_write before insert or update on public.records
for each row execute function public.records_before_write();

-- Helpers used by the security rules
create function public.my_company() returns uuid
language sql stable security definer set search_path = '' as $$
  select m.company_id from public.members m
  join public.companies c on c.id = m.company_id
  where m.user_id = auth.uid() and m.active and c.active
    and (c.expires_at is null or c.expires_at >= current_date)
$$;
create function public.is_super_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.super_admins where user_id = auth.uid())
$$;
create function public.my_company_any() returns uuid  -- even if blocked, so the app can show why
language sql stable security definer set search_path = '' as $$
  select company_id from public.members where user_id = auth.uid()
$$;
revoke execute on function public.my_company(), public.is_super_admin(), public.my_company_any() from public, anon;
grant execute on function public.my_company(), public.is_super_admin(), public.my_company_any() to authenticated;

alter table public.companies enable row level security;
alter table public.super_admins enable row level security;
alter table public.members enable row level security;
alter table public.records enable row level security;

-- Reads only; every change to companies/users goes through the admin edge function.
create policy companies_read on public.companies for select to authenticated
  using (id = (select public.my_company_any()) or (select public.is_super_admin()));
create policy super_admins_read on public.super_admins for select to authenticated
  using (user_id = (select auth.uid()));
create policy members_read on public.members for select to authenticated
  using (user_id = (select auth.uid()) or company_id = (select public.my_company()) or (select public.is_super_admin()));

create policy records_read on public.records for select to authenticated
  using (company_id = (select public.my_company()));
create policy records_insert on public.records for insert to authenticated
  with check (company_id = (select public.my_company()));
create policy records_update on public.records for update to authenticated
  using (company_id = (select public.my_company()))
  with check (company_id = (select public.my_company()));

revoke all on public.companies, public.super_admins, public.members, public.records from anon;
grant select on public.companies, public.super_admins, public.members to authenticated;
grant select, insert, update on public.records to authenticated;

-- Customer photos (CNIC front/back, customer picture). Path: <company_id>/<file>.jpg
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy photos_read on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select public.my_company())::text);
create policy photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select public.my_company())::text);
create policy photos_update on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select public.my_company())::text);

-- Note: the first Xeon Net admin was created once with the admin function's "setup" action.
