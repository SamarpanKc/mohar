-- Apply after 20261025090000_about_you_checks.sql. Field of work for working and self-employed people.
alter table public.profiles add column if not exists profession text
  check (profession in ('it', 'teaching', 'finance', 'health', 'government', 'business', 'driving', 'other'));
alter table public.profiles add column if not exists profession_other text
  check (profession_other is null or char_length(profession_other) <= 40);

-- Counts only, now with profession. Recreated because the column list changes.
drop view if exists public.profile_insights;
create view public.profile_insights as
select
  case
    when age < 18 then '13-17'
    when age < 25 then '18-24'
    when age < 35 then '25-34'
    when age < 45 then '35-44'
    else '45+'
  end as age_group,
  life_stage,
  profession,
  goal,
  income_band,
  count(*) as users
from (
  select extract(year from age(birth_date))::int as age, life_stage, profession, goal, income_band
  from public.profiles
  where about_answered_at is not null and birth_date is not null
) answered
group by 1, 2, 3, 4, 5;

revoke all on public.profile_insights from anon, authenticated;
