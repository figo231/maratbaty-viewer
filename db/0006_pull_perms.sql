create or replace function public.manager_pull(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_m managers; v_payload jsonb; v_at timestamptz; v_out jsonb; v_show_lite boolean;
begin
  select m.* into v_m from manager_sessions s join managers m on m.id = s.manager_id
   where s.token_hash = _tok_hash(p_token) and s.expires_at > now() and m.active;
  if v_m.id is null then raise exception 'bad_session' using errcode = '28000'; end if;

  select payload, pushed_at into v_payload, v_at from snapshots order by revision desc, id desc limit 1;
  if v_payload is null then return jsonb_build_object('ok', true, 'empty', true); end if;

  v_show_lite := (v_m.role = 'owner')
    or _lvl(coalesce(v_m.perms->>'employees','none')) >= 1
    or _lvl(coalesce(v_m.perms->>'attendance','none')) >= 1
    or _lvl(coalesce(v_m.perms->>'payroll','none')) >= 1;

  v_out := v_payload;

  v_out := jsonb_set(v_out, '{reports}', coalesce((
      select jsonb_agg(rep2) from (
        select jsonb_set(rep, '{branches}', coalesce((
                 select jsonb_agg(b) from jsonb_array_elements(rep->'branches') b
                  where cardinality(v_m.branches) = 0 or (b->>'branch') = any(v_m.branches)
               ), '[]'::jsonb)) as rep2
        from jsonb_array_elements(coalesce(v_payload->'reports','[]'::jsonb)) rep
        where (v_m.role = 'owner' or _lvl(coalesce(v_m.perms->>(case when (rep->>'key') in ('summary','compare') then 'payroll' else (rep->>'key') end),'none')) >= 1)
      ) x), '[]'::jsonb));

  v_out := jsonb_set(v_out, '{branches}', coalesce((
      select jsonb_agg(b) from jsonb_array_elements(coalesce(v_payload->'branches','[]'::jsonb)) b
       where cardinality(v_m.branches) = 0 or (b#>>'{}') = any(v_m.branches)
    ), '[]'::jsonb));

  v_out := jsonb_set(v_out, '{employees_lite}',
    case when v_show_lite then coalesce(v_payload->'employees_lite','[]'::jsonb) else '[]'::jsonb end);

  return jsonb_build_object('ok', true, 'display_name', v_m.display_name,
    'branches', v_m.branches, 'reports', v_m.reports, 'role', v_m.role, 'perms', v_m.perms,
    'pushed_at', v_at, 'payload', v_out);
end $$;
