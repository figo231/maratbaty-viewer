alter table public.managers add column if not exists perms jsonb not null default '{}'::jsonb;

create or replace function public._lvl(p text) returns int language sql immutable as $$
  select case coalesce(p,'none') when 'delete' then 3 when 'edit' then 2 when 'view' then 1 else 0 end;
$$;

create or replace function public._role_perms(p_role text) returns jsonb language sql immutable as $$
  select case coalesce(p_role,'viewer')
    when 'owner' then '{"employees":"delete","attendance":"delete","transactions":"delete","payroll":"view","receipts":"delete","batches":"delete","settings":"delete","managers":"delete"}'::jsonb
    when 'entry' then '{"attendance":"edit"}'::jsonb
    else '{"employees":"view","attendance":"view","transactions":"view","payroll":"view","receipts":"view","batches":"view","settings":"view","managers":"view"}'::jsonb
  end;
$$;

update public.managers set perms = public._role_perms(role) where perms = '{}'::jsonb;

create or replace function public._session_perm(p_session text, p_tab text, p_need text)
returns public.managers language plpgsql security definer set search_path = public, extensions as $$
declare m public.managers;
begin
  select mm.* into m from manager_sessions s join managers mm on mm.id = s.manager_id
   where s.token_hash = _tok_hash(p_session) and s.expires_at > now() and mm.active;
  if m.id is null then raise exception 'bad_session' using errcode = '28000'; end if;
  if m.role = 'owner' then return m; end if;
  if _lvl(coalesce(m.perms->>p_tab,'none')) < _lvl(p_need) then raise exception 'no_permission' using errcode = '42501'; end if;
  return m;
end $$;

-- ===== managers (user admin) =====
create or replace function public.owner_managers(p_session text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_m public.managers;
begin
  select * into v_m from public._session_perm(p_session, 'managers', 'view');
  return coalesce((select jsonb_agg(jsonb_build_object(
      'username', username, 'display_name', display_name, 'role', role,
      'branches', branches, 'reports', reports, 'perms', perms, 'active', active,
      'has_password', (pass_hash is not null and pass_hash <> ''),
      'has_mcp', (mcp_token_hash is not null), 'last_login_at', last_login_at) order by created_at)
    from managers), '[]'::jsonb);
end $$;

drop function if exists public.owner_manager_upsert(text,text,text,text,text[],text[],boolean,text);

create or replace function public.owner_manager_upsert(
  p_session text, p_username text, p_password text, p_display_name text,
  p_branches text[], p_reports text[], p_active boolean default true,
  p_role text default 'viewer', p_perms jsonb default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_m public.managers; v_uname text := lower(btrim(p_username));
declare v_exists boolean; v_hash text; v_perms jsonb;
begin
  select * into v_m from public._session_perm(p_session, 'managers', 'edit');
  if v_uname !~ '^[a-z0-9._-]{3,30}$' then raise exception 'bad_username'; end if;
  select exists(select 1 from managers where username = v_uname) into v_exists;
  if not v_exists and coalesce(p_password,'') = '' then raise exception 'password_required'; end if;
  v_hash := case when coalesce(p_password,'') = '' then null else crypt(p_password, gen_salt('bf',10)) end;
  v_perms := coalesce(p_perms, public._role_perms(coalesce(p_role,'viewer')));
  insert into managers (username, pass_hash, display_name, branches, reports, active, role, perms)
  values (v_uname, coalesce(v_hash, crypt(encode(gen_random_bytes(16),'hex'), gen_salt('bf',10))),
          coalesce(p_display_name,''), coalesce(p_branches,'{}'), coalesce(p_reports,'{}'),
          coalesce(p_active,true), coalesce(p_role,'viewer'), v_perms)
  on conflict (username) do update set
    pass_hash = coalesce(v_hash, managers.pass_hash),
    display_name = coalesce(p_display_name, managers.display_name),
    branches = coalesce(p_branches, managers.branches),
    reports = coalesce(p_reports, managers.reports),
    active = coalesce(p_active, managers.active),
    role = coalesce(p_role, managers.role),
    perms = coalesce(p_perms, managers.perms);
  return jsonb_build_object('ok', true, 'username', v_uname);
end $$;

create or replace function public.owner_manager_delete(p_session text, p_username text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_m public.managers;
begin
  select * into v_m from public._session_perm(p_session, 'managers', 'delete');
  if lower(btrim(p_username)) = v_m.username then raise exception 'cannot_delete_self'; end if;
  delete from managers where username = lower(btrim(p_username));
  return jsonb_build_object('ok', true);
end $$;

-- ===== employees =====
create or replace function public.owner_employees(p_session text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_m public.managers; v_out jsonb;
begin
  select * into v_m from public._session_perm(p_session, 'employees', 'view');
  with latest as (
    select distinct on (record_id) record_id, op, data
    from changes where entity = 'employees' order by record_id, id desc
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', record_id, 'emp', data) order by data->>'name'), '[]'::jsonb)
    into v_out from latest where op <> 'delete' and data is not null;
  return v_out;
end $$;

create or replace function public.owner_employee_save(p_session text, p_employee jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_m public.managers; v_id text; v_data jsonb; v_prev jsonb; v_name text;
begin
  select * into v_m from public._session_perm(p_session, 'employees', 'edit');
  v_name := btrim(coalesce(p_employee->>'name',''));
  if v_name = '' then raise exception 'name_required'; end if;
  v_id := nullif(btrim(coalesce(p_employee->>'id','')), '');
  if v_id is null then v_id := 'emp-' || encode(gen_random_bytes(6),'hex'); end if;
  select data into v_prev from changes where entity='employees' and record_id=v_id order by id desc limit 1;
  v_data := jsonb_build_object(
    'id', v_id, 'name', v_name,
    'phone', coalesce(p_employee->>'phone',''),
    'job', coalesce(p_employee->>'job',''),
    'branch', coalesce(p_employee->>'branch',''),
    'wageType', case when p_employee->>'wageType' = 'daily' then 'daily' else 'monthly' end,
    'basic', coalesce(nullif(p_employee->>'basic','')::numeric, 0),
    'dailyRate', coalesce(nullif(p_employee->>'dailyRate','')::numeric, 0),
    'shift', coalesce(p_employee->>'shift',''),
    'hireDate', nullif(btrim(coalesce(p_employee->>'hireDate','')), ''),
    'lastDay', nullif(btrim(coalesce(p_employee->>'lastDay','')), ''),
    'notes', coalesce(p_employee->>'notes',''),
    'active', coalesce((p_employee->>'active')::boolean, true));
  v_data := coalesce(v_prev,'{}'::jsonb) || v_data;
  insert into changes (entity, record_id, op, data, source, actor, client_ts)
  values ('employees', v_id, 'upsert', v_data, 'web', v_m.username, (extract(epoch from now())*1000)::bigint);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.owner_employee_delete(p_session text, p_id text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_m public.managers;
begin
  select * into v_m from public._session_perm(p_session, 'employees', 'delete');
  if coalesce(btrim(p_id),'') = '' then raise exception 'bad_id'; end if;
  insert into changes (entity, record_id, op, data, source, actor, client_ts)
  values ('employees', btrim(p_id), 'delete', null, 'web', v_m.username, (extract(epoch from now())*1000)::bigint);
  return jsonb_build_object('ok', true);
end $$;

-- ===== transactions =====
create or replace function public.owner_transactions(p_session text, p_month text default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_m public.managers; v_out jsonb;
begin
  select * into v_m from public._session_perm(p_session, 'transactions', 'view');
  with latest as (
    select distinct on (record_id) record_id, op, data from changes where entity='transactions' order by record_id, id desc
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', record_id, 'tx', data) order by data->>'date' desc, record_id desc), '[]'::jsonb)
    into v_out from latest
   where op <> 'delete' and data is not null
     and (coalesce(btrim(p_month),'') = '' or left(coalesce(data->>'date',''),7) = btrim(p_month));
  return v_out;
end $$;

create or replace function public.owner_transaction_save(p_session text, p_tx jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_m public.managers; v_id text; v_data jsonb; v_prev jsonb; v_type text;
begin
  select * into v_m from public._session_perm(p_session, 'transactions', 'edit');
  v_type := coalesce(nullif(btrim(p_tx->>'type'),''), 'loan');
  if v_type not in ('loan','bonus','overtime','penalty','payment','dayDeduction') then raise exception 'bad_type'; end if;
  if coalesce(btrim(p_tx->>'employeeId'),'') = '' then raise exception 'employee_required'; end if;
  if coalesce(btrim(p_tx->>'date'),'') = '' then raise exception 'date_required'; end if;
  if coalesce(nullif(p_tx->>'amount','')::numeric, 0) <= 0 then raise exception 'amount_required'; end if;
  v_id := nullif(btrim(coalesce(p_tx->>'id','')), '');
  if v_id is null then v_id := 'tx-' || encode(gen_random_bytes(6),'hex'); end if;
  select data into v_prev from changes where entity='transactions' and record_id=v_id order by id desc limit 1;
  v_data := jsonb_build_object('id', v_id, 'date', btrim(p_tx->>'date'), 'employeeId', btrim(p_tx->>'employeeId'),
    'type', v_type, 'amount', (p_tx->>'amount')::numeric,
    'branch', coalesce(p_tx->>'branch',''), 'note', coalesce(p_tx->>'note',''));
  v_data := coalesce(v_prev,'{}'::jsonb) || v_data;
  insert into changes (entity, record_id, op, data, source, actor, client_ts)
  values ('transactions', v_id, 'upsert', v_data, 'web', v_m.username, (extract(epoch from now())*1000)::bigint);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.owner_transaction_delete(p_session text, p_id text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_m public.managers;
begin
  select * into v_m from public._session_perm(p_session, 'transactions', 'delete');
  if coalesce(btrim(p_id),'') = '' then raise exception 'bad_id'; end if;
  insert into changes (entity, record_id, op, data, source, actor, client_ts)
  values ('transactions', btrim(p_id), 'delete', null, 'web', v_m.username, (extract(epoch from now())*1000)::bigint);
  return jsonb_build_object('ok', true);
end $$;

-- ===== attendance =====
create or replace function public.owner_attendance(p_session text, p_from text default null, p_to text default null, p_branch text default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_m public.managers; v_out jsonb;
begin
  select * into v_m from public._session_perm(p_session, 'attendance', 'view');
  with latest as (
    select distinct on (record_id) record_id, op, data from changes where entity='attendance' order by record_id, id desc
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', record_id, 'att', data) order by data->>'date' desc, record_id desc), '[]'::jsonb)
    into v_out from latest
   where op <> 'delete' and data is not null
     and (coalesce(btrim(p_from),'') = '' or coalesce(data->>'date','') >= btrim(p_from))
     and (coalesce(btrim(p_to),'') = '' or coalesce(data->>'date','') <= btrim(p_to))
     and (coalesce(btrim(p_branch),'') = '' or coalesce(data->>'branch','') = btrim(p_branch));
  return v_out;
end $$;

create or replace function public.owner_attendance_save(p_session text, p_att jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_m public.managers; v_id text; v_data jsonb; v_prev jsonb;
begin
  select * into v_m from public._session_perm(p_session, 'attendance', 'edit');
  if coalesce(btrim(p_att->>'employeeId'),'') = '' then raise exception 'employee_required'; end if;
  if coalesce(btrim(p_att->>'date'),'') = '' then raise exception 'date_required'; end if;
  if coalesce(btrim(p_att->>'status'),'') = '' then raise exception 'status_required'; end if;
  v_id := nullif(btrim(coalesce(p_att->>'id','')), '');
  if v_id is null then v_id := 'att-' || btrim(p_att->>'employeeId') || '-' || btrim(p_att->>'date'); end if;
  select data into v_prev from changes where entity='attendance' and record_id=v_id order by id desc limit 1;
  v_data := jsonb_build_object('id', v_id, 'date', btrim(p_att->>'date'), 'employeeId', btrim(p_att->>'employeeId'),
    'status', btrim(p_att->>'status'), 'arrival', coalesce(p_att->>'arrival',''), 'branch', coalesce(p_att->>'branch',''),
    'share', coalesce(nullif(p_att->>'share','')::numeric, 100), 'shift', coalesce(p_att->>'shift',''),
    'customStart', coalesce(p_att->>'customStart',''), 'note', coalesce(p_att->>'note',''));
  v_data := coalesce(v_prev,'{}'::jsonb) || v_data;
  insert into changes (entity, record_id, op, data, source, actor, client_ts)
  values ('attendance', v_id, 'upsert', v_data, 'web', v_m.username, (extract(epoch from now())*1000)::bigint);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.owner_attendance_delete(p_session text, p_id text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_m public.managers;
begin
  select * into v_m from public._session_perm(p_session, 'attendance', 'delete');
  if coalesce(btrim(p_id),'') = '' then raise exception 'bad_id'; end if;
  insert into changes (entity, record_id, op, data, source, actor, client_ts)
  values ('attendance', btrim(p_id), 'delete', null, 'web', v_m.username, (extract(epoch from now())*1000)::bigint);
  return jsonb_build_object('ok', true);
end $$;

-- ===== backups / settings =====
create or replace function public.owner_backup(p_session text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_m public.managers; v_s record; v_id bigint;
begin
  select * into v_m from public._session_perm(p_session, 'settings', 'edit');
  select install_id, revision, payload into v_s from snapshots order by revision desc, id desc limit 1;
  if v_s.payload is null then raise exception 'no_data'; end if;
  insert into backups (label, payload, install_id, revision, created_by)
  values (coalesce(nullif(p_note,''), 'نسخة يدوية من شاشة الإدارة'), v_s.payload, v_s.install_id, v_s.revision, v_m.username)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'revision', v_s.revision);
end $$;

create or replace function public.owner_backups(p_session text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_m public.managers;
begin
  select * into v_m from public._session_perm(p_session, 'settings', 'view');
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', b.id, 'label', b.label, 'revision', b.revision, 'created_at', b.created_at,
      'created_by', b.created_by, 'size', pg_column_size(b.payload),
      'employees', jsonb_array_length(coalesce(b.payload->'employees_lite','[]'::jsonb))) order by b.id desc)
    from (select * from backups order by id desc limit 20) b), '[]'::jsonb);
end $$;

create or replace function public.owner_restore(p_session text, p_backup_id bigint)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_m public.managers; v_b record; v_rev bigint; v_install uuid;
begin
  select * into v_m from public._session_perm(p_session, 'settings', 'edit');
  select * into v_b from backups where id = p_backup_id;
  if v_b.id is null then raise exception 'no_backup'; end if;
  v_install := coalesce(v_b.install_id, (select install_id from snapshots order by revision desc limit 1));
  if v_install is null then raise exception 'no_install'; end if;
  select coalesce(max(revision),0) + 1 into v_rev from snapshots where install_id = v_install;
  insert into snapshots (install_id, revision, payload) values (v_install, v_rev, v_b.payload);
  insert into backups (label, payload, install_id, revision, created_by)
  values ('قبل الرجوع لنسخة #' || p_backup_id,
          (select payload from snapshots where install_id = v_install and revision = v_rev - 1), v_install, v_rev - 1, v_m.username);
  return jsonb_build_object('ok', true, 'revision', v_rev);
end $$;

-- ===== manager_list: expose perms =====
drop function if exists public.manager_upsert(text,text,text,text,text[],text[],boolean,text);

create or replace function public.manager_upsert(
  p_token text, p_username text, p_password text, p_display_name text,
  p_branches text[], p_reports text[], p_active boolean default true,
  p_role text default 'viewer', p_perms jsonb default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_ok boolean; v_uname text := lower(btrim(p_username)); v_exists boolean; v_hash text; v_perms jsonb;
begin
  select exists(select 1 from installs where token_hash = _tok_hash(p_token)) into v_ok;
  if not v_ok then raise exception 'bad_token' using errcode = '28000'; end if;
  if v_uname !~ '^[a-z0-9._-]{3,30}$' then raise exception 'bad_username'; end if;
  select exists(select 1 from managers where username = v_uname) into v_exists;
  if not v_exists and coalesce(p_password,'') = '' then raise exception 'password_required'; end if;
  v_hash := case when coalesce(p_password,'') = '' then null else crypt(p_password, gen_salt('bf',10)) end;
  v_perms := coalesce(p_perms, public._role_perms(coalesce(p_role,'viewer')));
  insert into managers (username, pass_hash, display_name, branches, reports, active, role, perms)
  values (v_uname, coalesce(v_hash, crypt(encode(gen_random_bytes(16),'hex'), gen_salt('bf',10))),
          coalesce(p_display_name,''), coalesce(p_branches,'{}'), coalesce(p_reports,'{}'),
          coalesce(p_active,true), coalesce(p_role,'viewer'), v_perms)
  on conflict (username) do update set
    pass_hash = coalesce(v_hash, managers.pass_hash),
    display_name = coalesce(p_display_name, managers.display_name),
    branches = coalesce(p_branches, managers.branches),
    reports = coalesce(p_reports, managers.reports),
    active = coalesce(p_active, managers.active),
    role = coalesce(p_role, managers.role),
    perms = coalesce(p_perms, managers.perms);
  return jsonb_build_object('ok', true, 'username', v_uname);
end $$;

create or replace function public.manager_list(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_ok boolean;
begin
  select exists(select 1 from installs where token_hash = _tok_hash(p_token)) into v_ok;
  if not v_ok then raise exception 'bad_token' using errcode = '28000'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
    'username', username, 'display_name', display_name, 'role', role, 'perms', perms,
    'branches', branches, 'reports', reports, 'active', active,
    'has_password', (pass_hash is not null and pass_hash <> ''),
    'has_mcp', (mcp_token_hash is not null), 'last_login_at', last_login_at) order by created_at)
    from managers), '[]'::jsonb);
end $$;

grant execute on function public.manager_upsert(text,text,text,text,text[],text[],boolean,text,jsonb) to anon;
grant execute on function public.manager_list(text) to anon;
grant execute on function public.owner_manager_upsert(text,text,text,text,text[],text[],boolean,text,jsonb) to anon;
