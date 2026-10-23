-- Apply after 20261023034310_init.sql. Additive; existing records are retained.
alter table public.categories add column if not exists hue text;
alter table public.counterparties add column if not exists hue text;
alter table public.counterparties add column if not exists default_category_id uuid;

create table public.sync_history (
  user_id uuid not null references auth.users on delete cascade,
  entity text not null, record_id uuid not null, revision bigint not null,
  data jsonb not null, saved_at timestamptz not null default now(),
  primary key (user_id, entity, record_id, revision)
);
alter table public.sync_history enable row level security;
create policy "read own history" on public.sync_history for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.sync_history from anon, authenticated;
grant select on public.sync_history to authenticated;

create table public.sync_datasets (
 user_id uuid primary key references auth.users on delete cascade,
 currency text not null check (currency ~ '^[A-Z]{3}$')
);
alter table public.sync_datasets enable row level security;
create policy "read own dataset" on public.sync_datasets for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.sync_datasets from anon, authenticated;
grant select on public.sync_datasets to authenticated;

create function public.sync_open_dataset(p_currency text) returns text
language plpgsql security definer set search_path = '' as $$
declare code text;
begin
 if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean, false) then raise exception 'Sign in required'; end if;
 insert into public.sync_datasets(user_id,currency) values(auth.uid(),p_currency) on conflict do nothing;
 select currency into code from public.sync_datasets where user_id=auth.uid();
 return code;
end $$;
revoke all on function public.sync_open_dataset(text) from public;
grant execute on function public.sync_open_dataset(text) to authenticated;

create function public.sync_revision() returns trigger language plpgsql set search_path = '' as $$
begin
 new.revision := case when TG_OP = 'INSERT' then 1 else old.revision + 1 end;
 return new;
end $$;
create function public.sync_archive() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 insert into public.sync_history(user_id,entity,record_id,revision,data)
 values(new.user_id,TG_TABLE_NAME,new.id,new.revision,to_jsonb(new));
 return new;
end $$;

alter table public.accounts add column if not exists revision bigint not null default 1;
create trigger sync_revision before insert or update on public.accounts for each row execute function public.sync_revision();
create trigger sync_archive after insert or update on public.accounts for each row execute function public.sync_archive();
insert into public.sync_history(user_id,entity,record_id,revision,data)
 select user_id,'accounts',id,revision,to_jsonb(t) from public.accounts t on conflict do nothing;
-- All client writes now go through compare-and-set RPC; reads still use owner RLS.
revoke insert, update, delete on public.accounts from anon, authenticated;

alter table public.categories add column if not exists revision bigint not null default 1;
create trigger sync_revision before insert or update on public.categories for each row execute function public.sync_revision();
create trigger sync_archive after insert or update on public.categories for each row execute function public.sync_archive();
insert into public.sync_history(user_id,entity,record_id,revision,data)
 select user_id,'categories',id,revision,to_jsonb(t) from public.categories t on conflict do nothing;
-- All client writes now go through compare-and-set RPC; reads still use owner RLS.
revoke insert, update, delete on public.categories from anon, authenticated;

alter table public.counterparties add column if not exists revision bigint not null default 1;
create trigger sync_revision before insert or update on public.counterparties for each row execute function public.sync_revision();
create trigger sync_archive after insert or update on public.counterparties for each row execute function public.sync_archive();
insert into public.sync_history(user_id,entity,record_id,revision,data)
 select user_id,'counterparties',id,revision,to_jsonb(t) from public.counterparties t on conflict do nothing;
-- All client writes now go through compare-and-set RPC; reads still use owner RLS.
revoke insert, update, delete on public.counterparties from anon, authenticated;

alter table public.transactions add column if not exists revision bigint not null default 1;
create trigger sync_revision before insert or update on public.transactions for each row execute function public.sync_revision();
create trigger sync_archive after insert or update on public.transactions for each row execute function public.sync_archive();
insert into public.sync_history(user_id,entity,record_id,revision,data)
 select user_id,'transactions',id,revision,to_jsonb(t) from public.transactions t on conflict do nothing;
-- All client writes now go through compare-and-set RPC; reads still use owner RLS.
revoke insert, update, delete on public.transactions from anon, authenticated;

alter table public.ledger_entries add column if not exists revision bigint not null default 1;
create trigger sync_revision before insert or update on public.ledger_entries for each row execute function public.sync_revision();
create trigger sync_archive after insert or update on public.ledger_entries for each row execute function public.sync_archive();
insert into public.sync_history(user_id,entity,record_id,revision,data)
 select user_id,'ledger_entries',id,revision,to_jsonb(t) from public.ledger_entries t on conflict do nothing;
-- All client writes now go through compare-and-set RPC; reads still use owner RLS.
revoke insert, update, delete on public.ledger_entries from anon, authenticated;

-- New accounts get their profile; categories originate on the phone, with device UUIDs.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 insert into public.profiles(id) values(new.id);
 return new;
end $$;

create function public.sync_apply(p_entity text, p_record jsonb, p_expected bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 uid uuid := auth.uid(); rid uuid := (p_record->>'id')::uuid;
 current_row jsonb; incoming jsonb; allowed text[]; k text; ref_table text; ref_ok boolean;
 statement text; result jsonb;
begin
 if uid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'Sign in required'; end if;
 if p_entity not in ('accounts','categories','counterparties','transactions','ledger_entries') or rid is null then raise exception 'Invalid record'; end if;
 -- Serialize inserts too, so duplicate retries cannot race.
 perform pg_advisory_xact_lock(hashtextextended(uid::text || p_entity || rid::text,0));
 execute format('select to_jsonb(t) from public.%I t where id=$1 and user_id=$2 for update',p_entity) into current_row using rid,uid;
 case p_entity
 when 'accounts' then allowed := array['name','kind','institution','last4','opening_balance','deleted_at'];
 when 'categories' then allowed := array['name','icon','hue','direction','excluded_from_spending','deleted_at'];
 when 'counterparties' then allowed := array['name','kind','phone','aliases','hue','default_category_id','deleted_at'];
 when 'transactions' then allowed := array['account_id','to_account_id','direction','amount','occurred_at','counterparty_id','category_id','note','source','source_key','balance_after','needs_review','deleted_at'];
 when 'ledger_entries' then allowed := array['counterparty_id','transaction_id','amount','kind','occurred_at','due_on','note','deleted_at'];
 end case;
 incoming := jsonb_build_object('id',rid,'user_id',uid,'revision',1,'updated_at',now());
 foreach k in array allowed loop
  if not p_record ? k then raise exception 'Missing field'; end if;
  incoming := incoming || jsonb_build_object(k,p_record->k);
 end loop;
 if current_row is not null then
  -- Lost-response retry: acknowledge identical payload without creating another version.
  if (current_row - 'revision' - 'updated_at') = (incoming - 'revision' - 'updated_at') then
   return jsonb_build_object('status','applied','record',current_row);
  end if;
  if (current_row->>'revision')::bigint <> p_expected then
   return jsonb_build_object('status','conflict','record',current_row);
  end if;
 elsif p_expected <> 0 then
  raise exception 'Remote record missing';
 end if;
 -- RLS alone does not validate referenced rows. Check every FK belongs to this user.
 foreach k in array array['account_id','to_account_id','counterparty_id','category_id','transaction_id','default_category_id'] loop
  if incoming->>k is not null then
   ref_table := case when k in ('account_id','to_account_id') then 'accounts'
     when k='counterparty_id' then 'counterparties' when k='transaction_id' then 'transactions' else 'categories' end;
   execute format('select exists(select 1 from public.%I where id=$1 and user_id=$2)',ref_table) into ref_ok using (incoming->>k)::uuid,uid;
   if not ref_ok then raise exception 'Invalid reference'; end if;
  end if;
 end loop;
 if current_row is null then
  statement := format('insert into public.%1$I select (jsonb_populate_record(null::public.%1$I,$1)).* returning to_jsonb(%1$I.*)',p_entity);
  execute statement into result using incoming;
 else
  select string_agg(format('%I = (jsonb_populate_record(null::public.%I,$1)).%I',c,p_entity,c), ',') into statement from unnest(allowed) c;
  statement := format('update public.%1$I set %2$s where id=$2 and user_id=$3 returning to_jsonb(%1$I.*)',p_entity,statement);
  execute statement into result using incoming,rid,uid;
 end if;
 return jsonb_build_object('status','applied','record',result);
end $$;
revoke all on function public.sync_apply(text,jsonb,bigint) from public;
grant execute on function public.sync_apply(text,jsonb,bigint) to authenticated;
