-- Atlas — Supabase PostgreSQL 17 Production Schema & Row-Level Security (RLS)
-- Migration: 20261219222358_init_atlas_schema_and_rls
-- Region: eu-central-1 | Auth: Supabase Auth (auth.users)

-- 1. Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Watchlist Items
create table if not exists public.watchlist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null,
  created_at timestamptz not null default now(),
  unique (user_id, symbol)
);
create index if not exists idx_watchlist_items_user_id on public.watchlist_items(user_id);

-- 3. Portfolio Items
create table if not exists public.portfolio_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null,
  name text not null,
  category text not null,
  quantity double precision not null check (quantity > 0),
  avg_cost double precision not null check (avg_cost >= 0),
  cost_currency text not null default 'TRY' check (cost_currency in ('TRY', 'USD')),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_portfolio_items_user_id on public.portfolio_items(user_id);
create index if not exists idx_portfolio_items_user_symbol on public.portfolio_items(user_id, symbol);

-- 4. Portfolio Transactions
create table if not exists public.portfolio_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null,
  name text not null,
  category text not null,
  side text not null check (side in ('BUY', 'SELL')),
  quantity double precision not null check (quantity > 0),
  unit_price double precision not null check (unit_price >= 0),
  currency text not null default 'TRY' check (currency in ('TRY', 'USD')),
  note text,
  executed_at timestamptz not null default now()
);
create index if not exists idx_portfolio_transactions_user_id on public.portfolio_transactions(user_id);

-- 5. Savings Goals
create table if not exists public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  target_symbol text not null default 'TRY',
  target_amount double precision not null check (target_amount > 0),
  created_at timestamptz not null default now()
);
create index if not exists idx_savings_goals_user_id on public.savings_goals(user_id);

-- 6. Price Alerts
create table if not exists public.price_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null,
  asset_name text not null,
  condition text not null check (condition in ('ABOVE', 'BELOW')),
  target_price double precision not null check (target_price > 0),
  currency text not null default 'TRY' check (currency in ('TRY', 'USD')),
  note text,
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'TRIGGERED', 'DISMISSED')),
  triggered_price double precision,
  triggered_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_price_alerts_user_status on public.price_alerts(user_id, status);

-- 7. Chart Drawings
create table if not exists public.chart_drawings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null,
  timeframe text not null default '1D',
  tool text not null,
  points jsonb not null default '[]'::jsonb,
  color text not null default '#f06820',
  label text,
  created_at timestamptz not null default now()
);
create index if not exists idx_chart_drawings_user_symbol on public.chart_drawings(user_id, symbol);

-- Enable Row Level Security on every table
alter table public.profiles enable row level security;
alter table public.watchlist_items enable row level security;
alter table public.portfolio_items enable row level security;
alter table public.portfolio_transactions enable row level security;
alter table public.savings_goals enable row level security;
alter table public.price_alerts enable row level security;
alter table public.chart_drawings enable row level security;

-- Explicit Data API grants for authenticated users
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.watchlist_items to authenticated;
grant select, insert, update, delete on public.portfolio_items to authenticated;
grant select, insert, update, delete on public.portfolio_transactions to authenticated;
grant select, insert, update, delete on public.savings_goals to authenticated;
grant select, insert, update, delete on public.price_alerts to authenticated;
grant select, insert, update, delete on public.chart_drawings to authenticated;

-- RLS Policies: profiles
create policy "profiles_select_own" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "profiles_insert_own" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy "profiles_update_own" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- RLS Policies: watchlist_items
create policy "watchlist_select_own" on public.watchlist_items for select to authenticated using ((select auth.uid()) = user_id);
create policy "watchlist_insert_own" on public.watchlist_items for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "watchlist_delete_own" on public.watchlist_items for delete to authenticated using ((select auth.uid()) = user_id);

-- RLS Policies: portfolio_items
create policy "portfolio_select_own" on public.portfolio_items for select to authenticated using ((select auth.uid()) = user_id);
create policy "portfolio_insert_own" on public.portfolio_items for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "portfolio_update_own" on public.portfolio_items for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "portfolio_delete_own" on public.portfolio_items for delete to authenticated using ((select auth.uid()) = user_id);

-- RLS Policies: portfolio_transactions
create policy "transactions_select_own" on public.portfolio_transactions for select to authenticated using ((select auth.uid()) = user_id);
create policy "transactions_insert_own" on public.portfolio_transactions for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "transactions_delete_own" on public.portfolio_transactions for delete to authenticated using ((select auth.uid()) = user_id);

-- RLS Policies: savings_goals
create policy "goals_select_own" on public.savings_goals for select to authenticated using ((select auth.uid()) = user_id);
create policy "goals_insert_own" on public.savings_goals for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "goals_update_own" on public.savings_goals for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "goals_delete_own" on public.savings_goals for delete to authenticated using ((select auth.uid()) = user_id);

-- RLS Policies: price_alerts
create policy "alerts_select_own" on public.price_alerts for select to authenticated using ((select auth.uid()) = user_id);
create policy "alerts_insert_own" on public.price_alerts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "alerts_update_own" on public.price_alerts for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "alerts_delete_own" on public.price_alerts for delete to authenticated using ((select auth.uid()) = user_id);

-- RLS Policies: chart_drawings
create policy "drawings_select_own" on public.chart_drawings for select to authenticated using ((select auth.uid()) = user_id);
create policy "drawings_insert_own" on public.chart_drawings for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "drawings_update_own" on public.chart_drawings for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "drawings_delete_own" on public.chart_drawings for delete to authenticated using ((select auth.uid()) = user_id);
