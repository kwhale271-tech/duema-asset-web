-- デュエマ資産帳 スキーマ
-- Supabase ダッシュボードの SQL Editor に貼り付けて実行してください。

create extension if not exists pgcrypto;

create table if not exists public.holdings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source_id text not null,
  card_name text not null,
  model_number text,
  image_url text,
  civilization text,
  category text,
  pack_name text,
  quantity integer not null default 1 check (quantity >= 0),
  buy_price integer,
  memo text,
  current_price integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, source_id)
);

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source_id text not null,
  card_name text not null,
  model_number text,
  image_url text,
  quantity integer not null default 1 check (quantity > 0),
  unit_price integer not null default 0,
  purchase_date date not null default current_date,
  store_name text,
  memo text,
  created_at timestamptz not null default now()
);

create table if not exists public.planned_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source_id text not null,
  card_name text not null,
  model_number text,
  image_url text,
  civilization text,
  category text,
  pack_name text,
  quantity integer not null default 1 check (quantity > 0),
  target_price integer,
  memo text,
  current_price integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, source_id)
);

create table if not exists public.deletion_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  holding_snapshot jsonb not null,
  card_name text not null,
  model_number text,
  quantity integer not null,
  buy_price integer,
  price_at_deletion integer,
  deleted_at timestamptz not null default now(),
  restored_at timestamptz
);

create table if not exists public.price_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source_id text not null,
  price integer not null,
  recorded_at timestamptz not null default now()
);

create table if not exists public.portfolio_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  total_value integer not null,
  recorded_at timestamptz not null default now()
);

create index if not exists holdings_user_idx on public.holdings (user_id);
create index if not exists purchases_user_date_idx on public.purchases (user_id, purchase_date desc);
create index if not exists planned_user_idx on public.planned_purchases (user_id);
create index if not exists deletion_user_idx on public.deletion_log (user_id, deleted_at desc);
create index if not exists price_history_user_idx on public.price_history (user_id, source_id, recorded_at desc);
create index if not exists snapshots_user_idx on public.portfolio_snapshots (user_id, recorded_at);

-- Row Level Security: 本人のデータだけ読み書きできる
alter table public.holdings enable row level security;
alter table public.purchases enable row level security;
alter table public.planned_purchases enable row level security;
alter table public.deletion_log enable row level security;
alter table public.price_history enable row level security;
alter table public.portfolio_snapshots enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['holdings','purchases','planned_purchases','deletion_log','price_history','portfolio_snapshots']
  loop
    execute format('drop policy if exists "%s_select_own" on public.%I', t, t);
    execute format('drop policy if exists "%s_insert_own" on public.%I', t, t);
    execute format('drop policy if exists "%s_update_own" on public.%I', t, t);
    execute format('drop policy if exists "%s_delete_own" on public.%I', t, t);
    execute format('create policy "%s_select_own" on public.%I for select using (auth.uid() = user_id)', t, t);
    execute format('create policy "%s_insert_own" on public.%I for insert with check (auth.uid() = user_id)', t, t);
    execute format('create policy "%s_update_own" on public.%I for update using (auth.uid() = user_id) with check (auth.uid() = user_id)', t, t);
    execute format('create policy "%s_delete_own" on public.%I for delete using (auth.uid() = user_id)', t, t);
  end loop;
end $$;
