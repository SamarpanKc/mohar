-- Money is always bigint paisa. NPR 1,250.50 is stored as 125050.

create type public.account_kind as enum ('bank', 'wallet', 'cash', 'card');
create type public.txn_direction as enum ('in', 'out', 'transfer');
create type public.txn_source as enum ('manual', 'sms', 'notification', 'import');
create type public.party_kind as enum ('person', 'merchant', 'employer', 'other');

-- updated_at always comes from the server clock, on insert and on update.
-- The sync engine pulls by it, so a client must never be able to set it.
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text,
  currency char(3) not null default 'NPR',
  calendar text not null default 'BS' check (calendar in ('AD', 'BS')),
  updated_at timestamptz not null default now()
);

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  kind public.account_kind not null,
  institution text,                         -- 'Nabil Bank', 'eSewa'
  last4 text,                               -- matched against 'A/C XXXX1234' in SMS
  opening_balance bigint not null default 0,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.counterparties (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  kind public.party_kind not null default 'other',
  phone text,
  aliases text[] not null default '{}',     -- how this party appears in SMS text
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  icon text not null default 'circle',
  direction public.txn_direction not null default 'out',
  excluded_from_spending boolean not null default false,  -- lending, repayments
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  account_id uuid references public.accounts on delete set null,
  to_account_id uuid references public.accounts on delete set null,  -- transfers only
  direction public.txn_direction not null,
  amount bigint not null check (amount > 0),
  occurred_at timestamptz not null,
  counterparty_id uuid references public.counterparties on delete set null,
  category_id uuid references public.categories on delete set null,
  note text,
  source public.txn_source not null default 'manual',
  source_key text,              -- hash of the parsed fields for dedup, never the message
  balance_after bigint,         -- when the bank prints the balance in the SMS
  needs_review boolean not null default false,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (user_id, source_key)
);

-- amount > 0: they owe me more. amount < 0: I owe them more.
create table public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  counterparty_id uuid not null references public.counterparties on delete cascade,
  transaction_id uuid references public.transactions on delete set null,
  amount bigint not null check (amount <> 0),
  kind text not null check (kind in ('lent', 'borrowed', 'repayment', 'split', 'adjustment')),
  occurred_at timestamptz not null,
  due_on date,
  note text,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- Shared, read-only for users. You add banks here without shipping an app update.
create table public.parser_rules (
  id text primary key,                      -- 'nabil-debit-v2'
  source text not null check (source in ('sms', 'notification')),
  sender_pattern text not null,             -- regex on SMS sender ID or app package
  body_pattern text not null,               -- regex with numbered groups
  groups jsonb not null,                    -- {"amount": 1, "account": 2, "party": 3}
  direction public.txn_direction not null,
  institution text,
  priority int not null default 100,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

-- Same RLS, trigger and sync index on every per-user table.
do $$
declare t text;
begin
  foreach t in array array['accounts', 'counterparties', 'categories', 'transactions', 'ledger_entries'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "owner only" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format(
      'create trigger touch before insert or update on public.%I
         for each row execute function public.touch_updated_at()', t);
    execute format('create index on public.%I (user_id, updated_at)', t);
  end loop;
end $$;

create index on public.transactions (user_id, occurred_at desc);

alter table public.profiles enable row level security;
create policy "read own profile" on public.profiles for select to authenticated
  using ((select auth.uid()) = id);
create policy "update own profile" on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create trigger touch before update on public.profiles
  for each row execute function public.touch_updated_at();

alter table public.parser_rules enable row level security;
create policy "anyone signed in reads active rules" on public.parser_rules
  for select to authenticated using (active);

create view public.counterparty_balances with (security_invoker = true) as
  select user_id, counterparty_id, sum(amount) as balance
  from public.ledger_entries
  where deleted_at is null
  group by user_id, counterparty_id;

-- Every new user (anonymous included) gets a profile and starter categories.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  insert into public.categories (user_id, name, icon, direction, excluded_from_spending) values
    (new.id, 'Food & drinks',      'utensils',        'out', false),
    (new.id, 'Groceries',          'basket',          'out', false),
    (new.id, 'Transport',          'bus',             'out', false),
    (new.id, 'Rent & bills',       'home',            'out', false),
    (new.id, 'Mobile & internet',  'wifi',            'out', false),
    (new.id, 'Shopping',           'bag',             'out', false),
    (new.id, 'Health',             'pulse',           'out', false),
    (new.id, 'Family support',     'heart',           'out', false),
    (new.id, 'Lending',            'arrow-up-right',  'out', true),
    (new.id, 'Salary',             'briefcase',       'in',  false),
    (new.id, 'Repayment received', 'arrow-down-left', 'in',  true);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();