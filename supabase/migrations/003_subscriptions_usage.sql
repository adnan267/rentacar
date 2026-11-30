-- Subscriptions: monthly fee per company and the payments Xeon Net receives.
alter table public.companies add column fee integer not null default 0 check (fee >= 0); -- Rs. per month

create table public.subscription_payments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies on delete cascade,
  amount integer not null check (amount > 0),
  months integer not null default 1 check (months between 0 and 60), -- months added to the subscription
  paid_on date not null default current_date,
  method text,
  note text,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index subscription_payments_company_idx on public.subscription_payments (company_id, paid_on);
alter table public.subscription_payments enable row level security;
create policy subscription_payments_read on public.subscription_payments for select to authenticated
  using ((select public.is_super_admin()));
revoke all on public.subscription_payments from anon;
grant select on public.subscription_payments to authenticated;

-- Data used online per company (Xeon Net admin only).
create function public.admin_usage() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'Not allowed'; end if;
  return jsonb_build_object(
    'db_bytes', pg_database_size(current_database()),
    'companies', coalesce((select jsonb_agg(x) from (
      select r.company_id, count(*) as records, sum(pg_column_size(r.*))::bigint as bytes,
        count(*) filter (where r.kind = 'booking') as bookings,
        count(*) filter (where r.kind = 'customer') as customers,
        count(*) filter (where r.kind = 'car') as cars,
        max(r.updated_at) as last_change
      from public.records r group by r.company_id) x), '[]'::jsonb));
end $$;
revoke execute on function public.admin_usage() from public, anon;
grant execute on function public.admin_usage() to authenticated;
