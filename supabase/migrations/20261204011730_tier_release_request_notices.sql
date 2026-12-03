-- Preserve the publisher's opt-in in the tier release read by the history RPC.
create or replace function collab_private.publish_with_tier_notices(p_document_id text,p_payload jsonb,p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
  result jsonb;
begin
  if actor is null then raise exception 'sign in required' using errcode = '42501'; end if;
  result := collab_private.command(p_document_id,'publish',p_payload,p_request_id);
  if p_payload->'notifyRequesters' = 'true'::jsonb and result->>'status' = 'ok' then
    update public.collab_releases r
    set payload = jsonb_set(r.payload, '{notifyRequesters}', 'true'::jsonb)
    where r.id = (result->>'releaseId')::uuid and r.document_id = p_document_id and r.created_by = actor
      and r.payload->'notifyRequesters' is null
      and exists (select 1 from public.collab_documents d where d.id = r.document_id and d.kind = 'tier');
  end if;
  return result;
end;
$$;
revoke all on function collab_private.publish_with_tier_notices(text,jsonb,uuid) from public,anon,authenticated;
grant execute on function collab_private.publish_with_tier_notices(text,jsonb,uuid) to authenticated;

create or replace function public.collab_command(p_document_id text,p_operation text,p_payload jsonb,p_request_id uuid) returns jsonb
language sql security invoker set search_path = '' as $$
  select case when p_operation = 'publish' and p_payload->'notifyRequesters' = 'true'::jsonb
    then collab_private.publish_with_tier_notices(p_document_id,p_payload,p_request_id)
    else collab_private.command(p_document_id,p_operation,p_payload,p_request_id) end;
$$;
