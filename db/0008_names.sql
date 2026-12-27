create or replace function public.owner_attendance(p_session text, p_from text default null, p_to text default null, p_branch text default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_m public.managers; v_out jsonb;
begin
  select * into v_m from public._session_perm(p_session, 'attendance', 'view');
  with latest as (
    select distinct on (record_id) record_id, op, data from changes where entity='attendance' order by record_id, id desc
  ), emps as (
    select distinct on (record_id) record_id, data from changes where entity='employees' order by record_id, id desc
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', l.record_id, 'att', l.data, 'name', coalesce(e.data->>'name','')) order by l.data->>'date' desc, l.record_id desc), '[]'::jsonb)
    into v_out from latest l left join emps e on e.record_id = l.data->>'employeeId'
   where l.op <> 'delete' and l.data is not null
     and (coalesce(btrim(p_from),'') = '' or coalesce(l.data->>'date','') >= btrim(p_from))
     and (coalesce(btrim(p_to),'') = '' or coalesce(l.data->>'date','') <= btrim(p_to))
     and (coalesce(btrim(p_branch),'') = '' or coalesce(l.data->>'branch','') = btrim(p_branch));
  return v_out;
end $$;

create or replace function public.owner_transactions(p_session text, p_month text default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_m public.managers; v_out jsonb;
begin
  select * into v_m from public._session_perm(p_session, 'transactions', 'view');
  with latest as (
    select distinct on (record_id) record_id, op, data from changes where entity='transactions' order by record_id, id desc
  ), emps as (
    select distinct on (record_id) record_id, data from changes where entity='employees' order by record_id, id desc
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', l.record_id, 'tx', l.data, 'name', coalesce(e.data->>'name','')) order by l.data->>'date' desc, l.record_id desc), '[]'::jsonb)
    into v_out from latest l left join emps e on e.record_id = l.data->>'employeeId'
   where l.op <> 'delete' and l.data is not null
     and (coalesce(btrim(p_month),'') = '' or left(coalesce(l.data->>'date',''),7) = btrim(p_month));
  return v_out;
end $$;
