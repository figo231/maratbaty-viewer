-- أدوار + سجل تغييرات للمزامنة في الاتجاهين + نسخ احتياطية قبل المسح
alter table public.managers add column if not exists role text not null default 'viewer';
alter table public.managers add column if not exists can_edit_attendance boolean not null default false;

create table if not exists public.changes (
  id bigserial primary key,
  entity text not null,
  record_id text not null,
  op text not null,
  data jsonb,
  source text not null default 'install',
  actor text,
  client_ts bigint not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists changes_id_idx on public.changes (id);

create table if not exists public.backups (
  id bigserial primary key,
  label text,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.changes enable row level security;
alter table public.backups enable row level security;
revoke all on public.changes, public.backups from anon, authenticated;
revoke all on sequence public.changes_id_seq from anon, authenticated;
revoke all on sequence public.backups_id_seq from anon, authenticated;
grant select on public.changes, public.backups to service_role;
grant usage on schema public to service_role;
grant select on public.managers, public.snapshots to service_role;

-- دفعة تغييرات من البرنامج (بعد أي حفظ): upserts وحذف على مستوى السجل
create or replace function public.sync_push_changes(p_token text, p_changes jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_install uuid; v_count int := 0; r jsonb;
begin
  select id into v_install from installs where token_hash = _tok_hash(p_token);
  if v_install is null then raise exception 'bad_token' using errcode = '28000'; end if;
  for r in select * from jsonb_array_elements(coalesce(p_changes,'[]'::jsonb)) loop
    insert into changes (entity, record_id, op, data, source, actor, client_ts)
    values (r->>'entity', r->>'id', coalesce(r->>'op','upsert'),
            case when r->>'op' = 'delete' then null else r->'data' end,
            'install', null, coalesce((r->>'ts')::bigint, 0));
    v_count := v_count + 1;
  end loop;
  update installs set last_push_at = now() where id = v_install;
  return jsonb_build_object('ok', true, 'inserted', v_count,
    'last_id', coalesce((select max(id) from changes), 0));
end $$;

-- سحب التغييرات الجديدة (للبرنامج): كل اللي بعد آخر رقم شافه
create or replace function public.sync_pull_changes(p_token text, p_since bigint, p_limit int default 500)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_ok boolean; v_max bigint;
begin
  select exists(select 1 from installs where token_hash = _tok_hash(p_token)) into v_ok;
  if not v_ok then raise exception 'bad_token' using errcode = '28000'; end if;
  v_max := coalesce((select max(id) from changes), 0);
  return jsonb_build_object('ok', true, 'max_id', v_max, 'changes', coalesce((
    select jsonb_agg(jsonb_build_object('id', id, 'entity', entity, 'record_id', record_id,
      'op', op, 'data', data, 'actor', actor, 'client_ts', client_ts, 'created_at', created_at) order by id)
    from changes where id > coalesce(p_since,0) order by id limit greatest(1, least(coalesce(p_limit,500), 2000))
  ), '[]'::jsonb));
end $$;

revoke all on function public.sync_push_changes(text,jsonb) from public;
revoke all on function public.sync_pull_changes(text,bigint,int) from public;
grant execute on function public.sync_push_changes(text,jsonb) to anon;
grant execute on function public.sync_pull_changes(text,bigint,int) to anon;

select column_name from information_schema.columns where table_name='managers' and column_name in ('role','can_edit_attendance','mcp_token_hash');
