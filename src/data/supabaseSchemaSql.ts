export const SUPABASE_SCHEMA_SQL = `-- ============================================================================
-- FinLedger Smart Personal Expense Tracker — Supabase PostgreSQL Schema & RLS
-- Run this script once in your Supabase Dashboard -> SQL Editor -> New query
-- ============================================================================

-- 1. User Profiles linked to auth.users
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default 'FinLedger User',
  email text not null,
  currency_code text not null default 'INR' check (currency_code in ('INR', 'USD', 'EUR', 'GBP')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Trigger to auto-create profile row when a user signs up in Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, currency_code)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.email,
    coalesce(
      case
        when (new.raw_user_meta_data ->> 'currency_code') in ('INR', 'USD', 'EUR', 'GBP')
        then new.raw_user_meta_data ->> 'currency_code'
        else 'INR'
      end,
      'INR'
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. Financial Transactions
create table if not exists public.transactions (
  id bigserial primary key,
  transaction_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  transaction_date date not null,
  description text not null,
  amount numeric(12,2) not null check (amount > 0),
  transaction_type text not null check (transaction_type in ('Expense', 'Refund', 'Income')),
  category text not null,
  payment_method text not null,
  merchant text not null,
  notes text not null default '',
  month integer not null check (month between 1 and 12),
  year integer not null check (year between 2000 and 2100),
  month_label text not null,
  was_auto_categorised boolean not null default false,
  was_date_normalized boolean not null default false,
  original_date_format text,
  created_at timestamptz not null default now(),
  unique (user_id, transaction_id)
);

create index if not exists idx_transactions_user_date
  on public.transactions (user_id, transaction_date desc);

alter table public.transactions enable row level security;

drop policy if exists "Users manage own transactions" on public.transactions;
create policy "Users manage own transactions"
  on public.transactions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 3. Monthly Budgets
create table if not exists public.monthly_budgets (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null,
  monthly_limit numeric(12,2) not null check (monthly_limit >= 0),
  month integer not null check (month between 1 and 12),
  year integer not null check (year between 2000 and 2100),
  created_at timestamptz not null default now(),
  unique (user_id, category, month, year)
);

create index if not exists idx_budgets_user_period
  on public.monthly_budgets (user_id, year, month);

alter table public.monthly_budgets enable row level security;

drop policy if exists "Users manage own budgets" on public.monthly_budgets;
create policy "Users manage own budgets"
  on public.monthly_budgets for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 4. Deduplicated Budget Alerts
create table if not exists public.budget_alerts (
  alert_id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null,
  month integer not null check (month between 1 and 12),
  year integer not null check (year between 2000 and 2100),
  budget_limit numeric(12,2) not null,
  actual_net_spend numeric(12,2) not null,
  breach_amount numeric(12,2) not null default 0,
  utilisation_pct numeric(6,2) not null,
  threshold_pct integer not null check (threshold_pct in (50, 75, 85, 100, 101)),
  alert_status text not null,
  alert_message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, category, month, year, threshold_pct)
);

create index if not exists idx_alerts_user_created
  on public.budget_alerts (user_id, created_at desc);

alter table public.budget_alerts enable row level security;

drop policy if exists "Users manage own alerts" on public.budget_alerts;
create policy "Users manage own alerts"
  on public.budget_alerts for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 5. Savings Goals & Contributions
create table if not exists public.savings_goals (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  target_amount numeric(12,2) not null check (target_amount > 0),
  current_amount numeric(12,2) not null default 0 check (current_amount >= 0),
  target_date date not null,
  created_at timestamptz not null default now()
);

alter table public.savings_goals enable row level security;

drop policy if exists "Users manage own savings goals" on public.savings_goals;
create policy "Users manage own savings goals"
  on public.savings_goals for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.savings_contributions (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id bigint not null references public.savings_goals(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  note text not null default '',
  date date not null,
  created_at timestamptz not null default now()
);

alter table public.savings_contributions enable row level security;

drop policy if exists "Users manage own savings contributions" on public.savings_contributions;
create policy "Users manage own savings contributions"
  on public.savings_contributions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 6. Recurring Transactions
create table if not exists public.recurring_transactions (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  description text not null,
  merchant text not null,
  amount numeric(12,2) not null check (amount > 0),
  transaction_type text not null check (transaction_type in ('Expense', 'Refund', 'Income')),
  category text not null,
  payment_method text not null,
  frequency text not null check (frequency in ('Daily', 'Weekly', 'Monthly', 'Yearly')),
  next_due_date date not null,
  last_executed_date date,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.recurring_transactions enable row level security;

drop policy if exists "Users manage own recurring schedules" on public.recurring_transactions;
create policy "Users manage own recurring schedules"
  on public.recurring_transactions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
`;
