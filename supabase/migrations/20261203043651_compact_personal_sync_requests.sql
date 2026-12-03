create index if not exists user_settings_requests_created_at_idx
on public.user_settings_requests(created_at);

create or replace function collab_private.save_user_settings(
  p_content_key text, p_settings jsonb, p_expected_version bigint, p_request_id uuid
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  current_row public.user_content_settings;
  req public.user_settings_requests;
  request_input jsonb;
  fingerprint jsonb;
  result jsonb;
begin
  if actor is null then raise exception 'sign in required' using errcode = '42501'; end if;
  if length(coalesce(p_content_key, '')) not between 1 and 200 or p_settings is null
    or octet_length(p_settings::text) > 1048576 or p_expected_version < 0
    or p_expected_version is null or p_request_id is null then
    raise exception 'invalid personal settings' using errcode = '22023';
  end if;

  -- Serialize writes even before the account has its first setting.
  perform 1 from public.app_profiles where user_id = actor for update;
  if not found then raise exception 'profile required' using errcode = '42501'; end if;

  request_input := jsonb_build_object('settings', p_settings, 'expectedVersion', p_expected_version);
  fingerprint := jsonb_build_object('sha256', encode(sha256(convert_to(request_input::text, 'UTF8')), 'hex'));
  select * into req from public.user_settings_requests where user_id = actor and request_id = p_request_id;
  if found then
    -- Legacy records retain the full input until their normal expiry.
    if req.content_key <> p_content_key or (req.input <> fingerprint and req.input <> request_input) then
      raise exception 'request id reused' using errcode = '22023';
    end if;
    if req.response ->> 'status' = 'ok' then return req.response - 'settings'; end if;
    return req.response;
  end if;

  select * into current_row from public.user_content_settings where user_id = actor and content_key = p_content_key;
  if coalesce(current_row.version, 0) <> p_expected_version then
    result := jsonb_build_object('status', 'conflict', 'version', coalesce(current_row.version, 0),
      'settings', current_row.settings, 'updatedAt', current_row.updated_at);
  else
    insert into public.user_content_settings(user_id, content_key, settings, version, updated_at)
    values (actor, p_content_key, p_settings, p_expected_version + 1, now())
    on conflict (user_id, content_key) do update set settings = excluded.settings,
      version = excluded.version, updated_at = now()
    returning * into current_row;
    result := jsonb_build_object('status', 'ok', 'version', current_row.version, 'updatedAt', current_row.updated_at);
  end if;

  insert into public.user_settings_requests(user_id, request_id, content_key, input, response)
  values (actor, p_request_id, p_content_key, fingerprint, result);
  return result;
end;
$$;

create or replace function public.user_settings_save(
  p_content_key text, p_settings jsonb, p_expected_version bigint, p_request_id uuid
) returns jsonb
language sql security invoker set search_path = '' as $$
  select case when packet ->> 'status' = 'ok' then packet || jsonb_build_object('settings', p_settings) else packet end
  from collab_private.save_user_settings(p_content_key, p_settings, p_expected_version, p_request_id) as saved(packet);
$$;

create or replace function public.user_settings_save_compact(
  p_content_key text, p_settings jsonb, p_expected_version bigint, p_request_id uuid
) returns jsonb
language sql security invoker set search_path = '' as $$
  select collab_private.save_user_settings(p_content_key, p_settings, p_expected_version, p_request_id);
$$;
revoke all on function public.user_settings_save_compact(text,jsonb,bigint,uuid) from public, anon, authenticated;
grant execute on function public.user_settings_save_compact(text,jsonb,bigint,uuid) to authenticated;

create extension if not exists pg_cron;
select cron.schedule('mff-prune-personal-save-requests', '15 * * * *', $job$
  delete from public.user_settings_requests
  where (user_id, request_id) in (
    select user_id, request_id from public.user_settings_requests
    where created_at < now() - interval '30 days'
    order by created_at limit 10000
  );
  delete from account_private.signup_invites where expires_at < now() - interval '30 days';
$job$);
