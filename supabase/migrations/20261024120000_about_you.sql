-- Apply after 20261024090000_balance_anchor.sql. Additive; existing records are retained.
-- "About you" answers. The existing "update own profile" policy lets each user write only their row.
alter table public.profiles add column if not exists birth_date date;
alter table public.profiles add column if not exists life_stage text
  check (life_stage in ('student', 'working', 'self_employed', 'other'));
alter table public.profiles add column if not exists goal text
  check (goal in ('track', 'save', 'split', 'shop'));
alter table public.profiles add column if not exists money_kinds text[];
alter table public.profiles add column if not exists income_band text
  check (income_band in ('b1', 'b2', 'b3', 'b4', 'none'));
alter table public.profiles add column if not exists about_answered_at timestamptz;

-- Who uses Mohar, as counts only. No grant to app users: read it from the dashboard.
create or replace view public.profile_insights as
select
  case
    when age < 18 then '13-17'
    when age < 25 then '18-24'
    when age < 35 then '25-34'
    when age < 45 then '35-44'
    else '45+'
  end as age_group,
  life_stage,
  goal,
  income_band,
  count(*) as users
from (
  select extract(year from age(birth_date))::int as age, life_stage, goal, income_band
  from public.profiles
  where about_answered_at is not null and birth_date is not null
) answered
group by 1, 2, 3, 4;

revoke all on public.profile_insights from anon, authenticated;
