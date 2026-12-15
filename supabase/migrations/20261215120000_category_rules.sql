-- Synced category_rules table: earned rules (hits, overrides, last_used) follow the user across phones.
create table if not exists public.category_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  key text not null,
  category_id uuid references public.categories(id) on delete set null,
  hits integer not null default 0,
  overrides integer not null default 0,
  last_used timestamptz,
  revision bigint not null default 1,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists category_rules_user_key_idx on public.category_rules (user_id, key);

alter table public.category_rules enable row level security;
create policy "read own category_rules" on public.category_rules for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.category_rules from anon, authenticated;
grant select on public.category_rules to authenticated;

create trigger sync_revision before insert or update on public.category_rules for each row execute function public.sync_revision();
create trigger sync_archive after insert or update on public.category_rules for each row execute function public.sync_archive();

create or replace function public.sync_apply(p_entity text, p_record jsonb, p_expected bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 uid uuid := auth.uid(); rid uuid := (p_record->>'id')::uuid;
 current_row jsonb; incoming jsonb; allowed text[]; k text; ref_table text; ref_ok boolean;
 statement text; result jsonb;
begin
 if uid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'Sign in required'; end if;
 if p_entity not in ('accounts','categories','counterparties','transactions','ledger_entries','category_rules') or rid is null then raise exception 'Invalid record'; end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text || p_entity || rid::text,0));
 execute format('select to_jsonb(t) from public.%I t where id=$1 and user_id=$2 for update',p_entity) into current_row using rid,uid;
 case p_entity
 when 'accounts' then allowed := array['name','kind','institution','last4','aliases','opening_balance','balance_as_of','deleted_at'];
 when 'categories' then allowed := array['name','icon','hue','direction','excluded_from_spending','deleted_at'];
 when 'counterparties' then allowed := array['name','kind','phone','aliases','hue','default_category_id','deleted_at'];
 when 'transactions' then allowed := array['account_id','to_account_id','direction','amount','occurred_at','counterparty_id','category_id','note','source','source_key','balance_after','needs_review','deleted_at'];
 when 'ledger_entries' then allowed := array['counterparty_id','transaction_id','amount','kind','occurred_at','due_on','note','deleted_at'];
 when 'category_rules' then allowed := array['key','category_id','hits','overrides','last_used','deleted_at'];
 end case;
 incoming := jsonb_build_object('id',rid,'user_id',uid,'revision',1,'updated_at',now());
 foreach k in array allowed loop
  if not p_record ? k then raise exception 'Missing field'; end if;
  incoming := incoming || jsonb_build_object(k,p_record->k);
 end loop;
 if current_row is not null then
  if (current_row - 'revision' - 'updated_at') = (incoming - 'revision' - 'updated_at') then
   return jsonb_build_object('status','applied','record',current_row);
  end if;
  if (current_row->>'revision')::bigint <> p_expected then
   return jsonb_build_object('status','conflict','record',current_row);
  end if;
 elsif p_expected <> 0 then
  raise exception 'Remote record missing';
 end if;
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
