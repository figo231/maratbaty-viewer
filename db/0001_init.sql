-- Maratbaty online viewer - schema + RPCs (run in Supabase SQL editor, one shot)
create extension if not exists pgcrypto;

-- 1. local installs that push data
create table if not exists public.installs (
  id uuid primary key default gen_random_uuid(),
  label text not null default 'install',
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  last_push_at timestamptz
);

-- 2. published snapshots (keep the last few per install)
create table if not exists public.snapshots (
  id bigserial primary key,
  install_id uuid not null references public.installs(id) on delete cascade,
  revision bigint not null,
  payload jsonb not null,
  pushed_at timestamptz not null default now(),
  unique (install_id, revision)
);

-- 3. managers (read-only users)
create table if not exists public.managers (
  id uuid primary key default gen_random_uuid(),
  username text not null unique,
  pass_hash text not null,
  display_name text not null default '',
  branches text[] not null default '{}',   -- empty = all branches
  reports  text[] not null default '{}',   -- empty = all reports
  active boolean not null default true,
  created_at timestamptz not null default now(),
  last_login_at timestamptz
);

-- 4. sessions
create table if not exists public.manager_sessions (
  token_hash text primary key,
  manager_id uuid not null references public.managers(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

-- 5. login throttle
create table if not exists public.login_attempts (
  username text not null,
  at timestamptz not null default now(),
  ok boolean not null
);
create index if not exists login_attempts_username_at on public.login_attempts (username, at desc);

-- lock everything down: no direct table access for anon/authenticated
alter table public.installs enable row level security;
alter table public.snapshots enable row level security;
alter table public.managers enable row level security;
alter table public.manager_sessions enable row level security;
alter table public.login_attempts enable row level security;

revoke all on public.installs, public.snapshots, public.managers, public.manager_sessions, public.login_attempts from anon, authenticated;
revoke all on sequence public.snapshots_id_seq from anon, authenticated;

create or replace function public._tok_hash(p text) returns text
language sql immutable as $$ select encode(digest(p, 'sha256'), 'hex') $$;

-- ---------- device side (local program) ----------

create or replace function public.sync_push(p_token text, p_revision bigint, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_install uuid;
begin
  select id into v_install from installs where token_hash = _tok_hash(p_token);
  if v_install is null then raise exception 'bad_token' using errcode = '28000'; end if;

  insert into snapshots (install_id, revision, payload)
  values (v_install, p_revision, p_payload)
  on conflict (install_id, revision) do update set payload = excluded.payload, pushed_at = now();

  update installs set last_push_at = now() where id = v_install;

  delete from snapshots s where s.install_id = v_install and s.id not in (
    select id from snapshots where install_id = v_install order by revision desc limit 20
  );

  return jsonb_build_object('ok', true, 'revision', p_revision, 'at', now());
end $$;

-- create/update a manager from the local program (device token required)
create or replace function public.manager_upsert(
  p_token text, p_username text, p_password text, p_display_name text,
  p_branches text[], p_reports text[], p_active boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_ok boolean; v_uname text := lower(trim(p_username));
begin
  select exists(select 1 from installs where token_hash = _tok_hash(p_token)) into v_ok;
  if not v_ok then raise exception 'bad_token' using errcode = '28000'; end if;
  if v_uname !~ '^[a-z0-9._-]{3,30}$' then raise exception 'bad_username'; end if;

  insert into managers (username, pass_hash, display_name, branches, reports, active)
  values (v_uname, crypt(p_password, gen_salt('bf', 10)), coalesce(p_display_name,''),
          coalesce(p_branches,'{}'), coalesce(p_reports,'{}'), coalesce(p_active,true))
  on conflict (username) do update set
    pass_hash = case when p_password is null or p_password = '' then managers.pass_hash
                     else crypt(p_password, gen_salt('bf', 10)) end,
    display_name = coalesce(p_display_name, managers.display_name),
    branches = coalesce(p_branches, managers.branches),
    reports  = coalesce(p_reports,  managers.reports),
    active   = coalesce(p_active,   managers.active);

  return jsonb_build_object('ok', true, 'username', v_uname);
end $$;

create or replace function public.manager_list(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_ok boolean;
begin
  select exists(select 1 from installs where token_hash = _tok_hash(p_token)) into v_ok;
  if not v_ok then raise exception 'bad_token' using errcode = '28000'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'username', username, 'display_name', display_name,
      'branches', branches, 'reports', reports, 'active', active,
      'last_login_at', last_login_at) order by created_at)
    from managers), '[]'::jsonb);
end $$;

create or replace function public.manager_delete(p_token text, p_username text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_ok boolean;
begin
  select exists(select 1 from installs where token_hash = _tok_hash(p_token)) into v_ok;
  if not v_ok then raise exception 'bad_token' using errcode = '28000'; end if;
  delete from managers where username = lower(trim(p_username));
  return jsonb_build_object('ok', true);
end $$;

-- ---------- manager side (viewer) ----------

create or replace function public.manager_login(p_username text, p_password text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_m managers; v_fails int; v_token text;
begin
  select count(*) into v_fails from login_attempts
   where username = lower(trim(p_username)) and not ok and at > now() - interval '15 minutes';
  if v_fails >= 8 then raise exception 'too_many_attempts'; end if;

  select * into v_m from managers where username = lower(trim(p_username)) and active;
  if v_m.id is null or v_m.pass_hash <> crypt(p_password, v_m.pass_hash) then
    insert into login_attempts (username, ok) values (lower(trim(p_username)), false);
    raise exception 'bad_login';
  end if;

  insert into login_attempts (username, ok) values (v_m.username, true);
  delete from manager_sessions where expires_at < now() or manager_id = v_m.id;

  v_token := encode(gen_random_bytes(32), 'hex');
  insert into manager_sessions (token_hash, manager_id, expires_at)
  values (_tok_hash(v_token), v_m.id, now() + interval '12 hours');
  update managers set last_login_at = now() where id = v_m.id;

  return jsonb_build_object('ok', true, 'token', v_token,
    'display_name', v_m.display_name, 'branches', v_m.branches,
    'reports', v_m.reports, 'expires_at', now() + interval '12 hours');
end $$;

-- tiny call for polling: returns the current revision only
create or replace function public.manager_revision(p_token text)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_m managers; v_rev bigint;
begin
  select m.* into v_m from manager_sessions s join managers m on m.id = s.manager_id
   where s.token_hash = _tok_hash(p_token) and s.expires_at > now() and m.active;
  if v_m.id is null then raise exception 'bad_session' using errcode = '28000'; end if;
  select revision into v_rev from snapshots order by revision desc, id desc limit 1;
  return coalesce(v_rev, 0);
end $$;

-- the filtered payload for this manager
create or replace function public.manager_pull(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_m managers; v_payload jsonb; v_at timestamptz; v_out jsonb;
begin
  select m.* into v_m from manager_sessions s join managers m on m.id = s.manager_id
   where s.token_hash = _tok_hash(p_token) and s.expires_at > now() and m.active;
  if v_m.id is null then raise exception 'bad_session' using errcode = '28000'; end if;

  select payload, pushed_at into v_payload, v_at from snapshots order by revision desc, id desc limit 1;
  if v_payload is null then return jsonb_build_object('ok', true, 'empty', true); end if;

  -- filter branches and reports server-side
  select jsonb_set(
           jsonb_set(v_payload, '{reports}', coalesce((
             select jsonb_agg(r) from (
               select jsonb_set(rep, '{branches}', coalesce((
                        select jsonb_agg(b) from jsonb_array_elements(rep->'branches') b
                         where cardinality(v_m.branches) = 0 or (b->>'branch') = any(v_m.branches)
                      ), '[]'::jsonb))
                      as rep
               from jsonb_array_elements(coalesce(v_payload->'reports','[]'::jsonb)) rep
               where cardinality(v_m.reports) = 0 or (rep->>'key') = any(v_m.reports)
             ) x), '[]'::jsonb)),
           '{branches}', coalesce((
             select jsonb_agg(b) from jsonb_array_elements(coalesce(v_payload->'branches','[]'::jsonb)) b
              where cardinality(v_m.branches) = 0 or (b#>>'{}') = any(v_m.branches)
           ), '[]'::jsonb))
         , '{}'::jsonb) into v_out;

  return jsonb_build_object('ok', true, 'display_name', v_m.display_name,
    'branches', v_m.branches, 'reports', v_m.reports,
    'pushed_at', v_at, 'payload', v_out);
end $$;

revoke all on function public.sync_push(text,bigint,jsonb) from public;
revoke all on function public.manager_upsert(text,text,text,text,text[],text[],boolean) from public;
revoke all on function public.manager_list(text) from public;
revoke all on function public.manager_delete(text,text) from public;
revoke all on function public.manager_login(text,text) from public;
revoke all on function public.manager_revision(text) from public;
revoke all on function public.manager_pull(text) from public;

grant execute on function public.sync_push(text,bigint,jsonb) to anon;
grant execute on function public.manager_upsert(text,text,text,text,text[],text[],boolean) to anon;
grant execute on function public.manager_list(text) to anon;
grant execute on function public.manager_delete(text,text) to anon;
grant execute on function public.manager_login(text,text) to anon;
grant execute on function public.manager_revision(text) to anon;
grant execute on function public.manager_pull(text) to anon;
