-- Apply after 20261024120000_about_you.sql. Only the four known kinds of money may be saved.
alter table public.profiles drop constraint if exists profiles_money_kinds_check;
alter table public.profiles add constraint profiles_money_kinds_check
  check (money_kinds is null or money_kinds <@ array['bank', 'wallet', 'cash', 'card']::text[]);
