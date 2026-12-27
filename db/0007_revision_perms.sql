drop function if exists public.manager_revision(text);

create or replace function public.manager_revision(p_token text)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare v_m managers; v_rev bigint;
begin
  select m.* into v_m from manager_sessions s join managers m on m.id = s.manager_id
   where s.token_hash = _tok_hash(p_token) and s.expires_at > now() and m.active;
  if v_m.id is null then raise exception 'bad_session' using errcode = '28000'; end if;
  select revision into v_rev from snapshots order by revision desc, id desc limit 1;
  return coalesce(v_rev,0)::text || '-' ||
         substr(md5(coalesce(v_m.perms::text,'') || '|' || coalesce(v_m.role,'') || '|' || coalesce(v_m.branches::text,'')), 1, 10);
end $$;

create or replace function public.my_perms(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_m managers;
begin
  select m.* into v_m from manager_sessions s join managers m on m.id = s.manager_id
   where s.token_hash = _tok_hash(p_token) and s.expires_at > now() and m.active;
  if v_m.id is null then raise exception 'bad_session' using errcode = '28000'; end if;
  return jsonb_build_object('username', v_m.username, 'display_name', v_m.display_name,
    'role', v_m.role, 'perms', coalesce(v_m.perms,'{}'::jsonb), 'branches', v_m.branches);
end $$;

grant execute on function public.manager_revision(text) to anon;
grant execute on function public.my_perms(text) to anon;
