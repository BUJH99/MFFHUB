-- Review every pending tier request for one character at once.
-- The publisher picks one requested tier; the server moves the draft entry under the
-- document lock, accepts the requests for that tier and rejects the others.
create or replace function collab_private.review_tier_request(p_document_id text,p_payload jsonb,p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
  d public.collab_documents; e public.collab_entities; req public.collab_requests;
  review_status text := p_payload->>'status';
  entity_id text := p_payload->>'entityId';
  tier_id text := p_payload->>'tierId';
  v_message text := left(coalesce(p_payload->>'message',''),2000);
  v_other_message text := left(coalesce(nullif(p_payload->>'otherMessage',''),p_payload->>'message',''),2000);
  v_summary text := coalesce(p_payload->>'summary','');
  ids uuid[]; next_payload jsonb; audit jsonb := '[]'; moved boolean := false; result jsonb;
begin
  if actor is null then raise exception 'sign in required' using errcode = '42501'; end if;
  if p_request_id is null or jsonb_typeof(p_payload) is distinct from 'object' or octet_length(p_payload::text) > 65536 or length(v_summary) > 2000 then
    raise exception 'invalid command' using errcode = '22023';
  end if;
  select * into strict d from public.collab_documents where id = p_document_id for update;
  if not collab_private.can_read(d.id) or collab_private.role_for(d.id) not in ('publisher','admin') then
    raise exception 'publisher permission required' using errcode = '42501';
  end if;
  select * into req from public.collab_requests where actor_id = actor and request_id = p_request_id;
  if found then
    if req.document_id <> d.id or req.operation <> 'review_tier_request' or req.input <> p_payload then
      raise exception 'request id reused for different command' using errcode = '22023';
    end if;
    return req.response;
  end if;
  if d.kind <> 'tier' or review_status is null or review_status not in ('accepted','rejected')
    or length(coalesce(entity_id,'')) not between 1 and 200
    or jsonb_typeof(p_payload->'proposalIds') is distinct from 'array' or jsonb_array_length(p_payload->'proposalIds') not between 1 and 100
    or (review_status = 'rejected' and length(trim(v_message)) = 0) then
    raise exception 'invalid tier review' using errcode = '22023';
  end if;
  select array_agg(distinct x::uuid) into ids from jsonb_array_elements_text(p_payload->'proposalIds') x;
  if cardinality(ids) <> jsonb_array_length(p_payload->'proposalIds') then raise exception 'duplicate proposal ids' using errcode = '22023'; end if;
  perform 1 from public.collab_proposals p where p.id = any(ids) for update;
  -- Each request must still be pending and change only this character's entry.
  if (select count(*) from public.collab_proposals p where p.id = any(ids) and p.document_id = d.id and p.status = 'pending'
      and jsonb_typeof(p.changes) = 'array' and jsonb_array_length(p.changes) = 1 and p.changes->0->>'id' = entity_id
      and p.changes->0->'payload'->>'type' = 'tier-entry') <> cardinality(ids) then
    raise exception 'proposal already reviewed or invalid' using errcode = '22023';
  end if;
  if review_status = 'accepted' then
    if length(coalesce(tier_id,'')) not between 1 and 200
      or not exists (select 1 from public.collab_proposals p where p.id = any(ids) and p.changes->0->'payload'->>'tierId' = tier_id)
      or not exists (select 1 from public.collab_entities g where g.document_id = d.id and g.id = tier_id and not g.deleted and g.payload->>'type' = 'tier-group') then
      raise exception 'invalid tier review target' using errcode = '22023';
    end if;
    select * into e from public.collab_entities where document_id = d.id and id = entity_id for update;
    if e.id is null or e.deleted then
      select p.changes->0->'payload' into next_payload from public.collab_proposals p
      where p.id = any(ids) and p.changes->0->'payload'->>'tierId' = tier_id order by p.created_at limit 1;
    elsif e.payload->>'type' is distinct from 'tier-entry' then
      raise exception 'invalid tier review target' using errcode = '22023';
    elsif e.payload->>'tierId' is distinct from tier_id then
      next_payload := e.payload;
    end if;
    if next_payload is not null then
      next_payload := jsonb_set(jsonb_set(next_payload,'{tierId}',to_jsonb(tier_id)),'{position}',to_jsonb(coalesce((
        select max((x.payload->>'position')::numeric) from public.collab_entities x
        where x.document_id = d.id and not x.deleted and x.payload->>'type' = 'tier-entry' and x.payload->>'tierId' = tier_id),0) + 1024));
      perform collab_private.validate_payload(d.kind,next_payload);
      audit := jsonb_build_array(jsonb_build_object('id',entity_id,'before',case when e.id is null then null else collab_private.entity_json(e) end,'after',next_payload));
      insert into public.collab_entities(document_id,id,payload,version,deleted,updated_by)
      values(d.id,entity_id,next_payload,coalesce(e.version,0) + 1,false,actor)
      on conflict(document_id,id) do update set payload = excluded.payload,version = excluded.version,deleted = false,updated_by = actor,updated_at = now();
      moved := true;
    end if;
  end if;
  update public.collab_proposals p
  set status = case when review_status = 'accepted' and p.changes->0->'payload'->>'tierId' = tier_id then 'accepted' else 'rejected' end,
    review_message = case when review_status = 'accepted' and p.changes->0->'payload'->>'tierId' is distinct from tier_id then v_other_message else v_message end,
    reviewed_by = actor, reviewed_at = now(), review_selection = null
  where p.id = any(ids);
  update public.collab_documents set draft_revision = draft_revision + case when moved then 1 else 0 end, updated_at = now()
  where id = d.id returning * into d;
  insert into public.collab_events(document_id,actor_id,operation,revision,summary,changes) values(d.id,actor,'review_proposal',d.draft_revision,v_summary,audit);
  result := jsonb_build_object('status','ok','documentRevision',d.draft_revision);
  insert into public.collab_requests(actor_id,request_id,document_id,operation,input,response) values(actor,p_request_id,d.id,'review_tier_request',p_payload,result);
  return result;
end;
$$;
revoke all on function collab_private.review_tier_request(text,jsonb,uuid) from public,anon,authenticated;
grant execute on function collab_private.review_tier_request(text,jsonb,uuid) to authenticated;

create or replace function public.collab_command(p_document_id text,p_operation text,p_payload jsonb,p_request_id uuid) returns jsonb
language sql security invoker set search_path = '' as $$
  select case
    when p_operation = 'publish' and p_payload->'notifyRequesters' = 'true'::jsonb
      then collab_private.publish_with_tier_notices(p_document_id,p_payload,p_request_id)
    when p_operation = 'review_tier_request'
      then collab_private.review_tier_request(p_document_id,p_payload,p_request_id)
    else collab_private.command(p_document_id,p_operation,p_payload,p_request_id) end;
$$;
