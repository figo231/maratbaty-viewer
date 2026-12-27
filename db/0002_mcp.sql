-- توكن MCP لكل مدير (بيتولد من تاب المديرين، وبيتلغي مع الإيقاف أو الإلغاء)
alter table public.managers add column if not exists mcp_token_hash text;

create or replace function public.manager_mcp_token(p_token text, p_username text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_ok boolean; v_raw text; v_uname text := lower(trim(p_username)); v_active boolean;
begin
  select exists(select 1 from installs where token_hash = _tok_hash(p_token)) into v_ok;
  if not v_ok then raise exception 'bad_token' using errcode = '28000'; end if;
  select active into v_active from managers where username = v_uname;
  if v_active is null then raise exception 'no_manager'; end if;
  if not v_active then raise exception 'manager_inactive'; end if;

  v_raw := encode(gen_random_bytes(24), 'hex');
  update managers set mcp_token_hash = _tok_hash(v_raw) where username = v_uname;
  return jsonb_build_object('ok', true, 'username', v_uname, 'mcp_token', v_raw);
end $$;

create or replace function public.manager_mcp_revoke(p_token text, p_username text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_ok boolean;
begin
  select exists(select 1 from installs where token_hash = _tok_hash(p_token)) into v_ok;
  if not v_ok then raise exception 'bad_token' using errcode = '28000'; end if;
  update managers set mcp_token_hash = null where username = lower(trim(p_username));
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.manager_mcp_token(text,text) from public;
revoke all on function public.manager_mcp_revoke(text,text) from public;
grant execute on function public.manager_mcp_token(text,text) to anon;
grant execute on function public.manager_mcp_revoke(text,text) to anon;
