-- Apply after 20261216120000_delete_my_account.sql. Additive; existing records are retained.
-- Your monthly spending limit (minor units of your currency) lives in the account, so it
-- comes back after signing out, reinstalling or moving phones. The newest change wins.
alter table public.profiles add column if not exists monthly_limit bigint
  check (monthly_limit is null or monthly_limit >= 0);
alter table public.profiles add column if not exists monthly_limit_at timestamptz;
