alter table public.collab_proposals add column if not exists review_selection jsonb;

-- The command holds the document lock while building and applying this subset.
create or replace function collab_private.selected_alliance_changes(p_document_id text, p_changes jsonb, p_selection jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  proposed jsonb;
  slots jsonb;
  current_payload jsonb;
  proposed_payload jsonb;
  merged_members jsonb;
  chosen jsonb := '[]';
begin
  if jsonb_typeof(p_changes) is distinct from 'array' or jsonb_typeof(p_selection) is distinct from 'object' then
    raise exception 'invalid alliance review selection' using errcode = '22023';
  end if;
  for proposed in select value from jsonb_array_elements(p_changes) loop
    slots := p_selection -> (proposed->>'id');
    if slots is null then continue; end if;
    if slots = 'null'::jsonb then
      chosen := chosen || jsonb_build_array(proposed);
      continue;
    end if;
    if jsonb_typeof(slots) <> 'array' then
      raise exception 'invalid alliance slot selection' using errcode = '22023';
    end if;
    if jsonb_array_length(slots) not between 1 and 3
      or exists (select 1 from jsonb_array_elements(slots) as s(value) where s.value not in ('0'::jsonb, '1'::jsonb, '2'::jsonb))
      or (select count(distinct s.value) from jsonb_array_elements(slots) as s(value)) <> jsonb_array_length(slots) then
      raise exception 'invalid alliance slot selection' using errcode = '22023';
    end if;
    select payload into current_payload from public.collab_entities
      where document_id = p_document_id and id = proposed->>'id' and not deleted;
    proposed_payload := proposed->'payload';
    if current_payload->>'type' is distinct from 'battle-team'
      or proposed_payload->>'type' is distinct from 'battle-team'
      or current_payload - 'members' is distinct from proposed_payload - 'members' then
      raise exception 'alliance team changed; reload before review' using errcode = '22023';
    end if;
    if jsonb_typeof(current_payload->'members') is distinct from 'array'
      or jsonb_typeof(proposed_payload->'members') is distinct from 'array' then
      raise exception 'invalid alliance members' using errcode = '22023';
    end if;
    if jsonb_array_length(current_payload->'members') <> 3 or jsonb_array_length(proposed_payload->'members') <> 3 then
      raise exception 'invalid alliance members' using errcode = '22023';
    end if;
    select jsonb_agg(
      case when slots @> jsonb_build_array(i) then proposed_payload->'members'->i
        else current_payload->'members'->i end order by i
    ) into merged_members from generate_series(0, 2) as indexes(i);
    chosen := chosen || jsonb_build_array(jsonb_set(proposed, '{payload,members}', merged_members));
  end loop;
  if jsonb_array_length(chosen) = 0 or jsonb_array_length(chosen) <> (select count(*) from jsonb_object_keys(p_selection)) then
    raise exception 'no matching alliance changes selected' using errcode = '22023';
  end if;
  return chosen;
end;
$$;
revoke all on function collab_private.selected_alliance_changes(text, jsonb, jsonb) from public, anon, authenticated;

create or replace function collab_private.command(p_document_id text,p_operation text,p_payload jsonb,p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d public.collab_documents; e public.collab_entities; r public.collab_releases; req public.collab_requests;
 actor uuid:=auth.uid(); v_role text; result jsonb; changes jsonb; change jsonb; conflicts jsonb:='[]'; audit jsonb:='[]';
 summary text:=coalesce(p_payload->>'summary',''); proposal public.collab_proposals; operation text:=case when p_operation='review_alliance_proposal' then 'review_proposal' else p_operation end;
 selective_review boolean:=p_operation='review_alliance_proposal'; release_id uuid; old_entities jsonb; reorder boolean:=false; expected_revision bigint;
begin
 if actor is null then raise exception 'sign in required' using errcode='42501'; end if;
 if p_request_id is null or jsonb_typeof(p_payload) is distinct from 'object' or octet_length(p_payload::text)>2097152 or length(summary)>2000 then raise exception 'invalid command' using errcode='22023'; end if;
 -- All writers lock the same document, then compare entity versions atomically.
 select * into strict d from public.collab_documents where id=p_document_id for update;
 v_role:=collab_private.role_for(d.id);
 if not collab_private.can_read(d.id) then raise exception 'document access denied' using errcode='42501'; end if;
 if operation='propose' then null;
 elsif operation in ('publish','restore','review_proposal','source_review') and v_role not in ('publisher','admin') then raise exception 'publisher permission required' using errcode='42501';
 elsif operation in ('member','initialize','source_run','metadata','settings') and v_role<>'admin' then raise exception 'administrator permission required' using errcode='42501';
 elsif operation not in ('publish','restore','review_proposal','source_review','member','initialize','source_run','metadata','settings') and v_role='viewer' then raise exception 'editor permission required' using errcode='42501'; end if;
 -- Permission is rechecked even when retrying a previously successful request.
 select * into req from public.collab_requests where actor_id=actor and request_id=p_request_id;
 if found then
   if req.document_id<>d.id or req.operation<>operation or req.input<>p_payload then raise exception 'request id reused for different command' using errcode='22023'; end if;
   return req.response;
 end if;
 if operation='review_proposal' then
   select * into strict proposal from public.collab_proposals where document_id=d.id and id=(p_payload->>'proposalId')::uuid for update;
   if proposal.status<>'pending' then raise exception 'proposal already reviewed' using errcode='22023'; end if;
   if selective_review then
     if d.kind<>'alliance' or p_payload->>'status' is distinct from 'accepted' then raise exception 'invalid alliance review' using errcode='22023'; end if;
     if d.published_release_id::text is distinct from p_payload->>'expectedReleaseId' then raise exception 'published release changed; reload before review' using errcode='22023'; end if;
     changes:=collab_private.selected_alliance_changes(d.id,proposal.changes,p_payload->'selection');
   elsif p_payload->>'status'='accepted' then changes:=proposal.changes;
   elsif p_payload->>'status'<>'rejected' or p_payload->>'status' is null then raise exception 'invalid review status' using errcode='22023'; end if;
 end if;
 if operation in ('save','initialize') or (operation='review_proposal' and p_payload->>'status'='accepted') then
   if operation='initialize' then
     if d.draft_revision<>0 or exists(select 1 from public.collab_entities where document_id=d.id) then raise exception 'document already initialized' using errcode='22023'; end if;
     select jsonb_agg(jsonb_build_object('id',x->>'id','payload',x->'payload','expectedVersion',0)) into changes from jsonb_array_elements(p_payload->'entities') x;
   elsif operation='save' then changes:=p_payload->'changes'; end if;
   if jsonb_typeof(changes) is distinct from 'array' or jsonb_array_length(changes) not between 1 and 2000 then raise exception 'invalid changes' using errcode='22023'; end if;
   if (select count(*) from jsonb_array_elements(changes))<>(select count(distinct x->>'id') from jsonb_array_elements(changes) x) then raise exception 'duplicate entity changes' using errcode='22023'; end if;
   for change in select value from jsonb_array_elements(changes) loop
     if length(coalesce(change->>'id','')) not between 1 and 200 or coalesce(change->>'expectedVersion','') !~ '^[0-9]+$' then raise exception 'invalid entity version' using errcode='22023'; end if;
     select * into e from public.collab_entities where document_id=d.id and id=change->>'id';
     if d.kind='tier' and (e.id is null or e.deleted or change->'payload' is null or change->'payload'='null'::jsonb
       or e.payload->>'type' is distinct from change->'payload'->>'type'
       or e.payload->'position' is distinct from change->'payload'->'position'
       or e.payload->>'tierId' is distinct from change->'payload'->>'tierId') then reorder:=true; end if;
     if coalesce(e.version,0)<>(change->>'expectedVersion')::bigint then conflicts:=conflicts||jsonb_build_array(jsonb_build_object('id',change->>'id','expectedVersion',(change->>'expectedVersion')::bigint,'current',case when e.id is null then null else collab_private.entity_json(e) end)); end if;
     if change->'payload' is not null and change->'payload'<>'null'::jsonb then perform collab_private.validate_payload(d.kind,change->'payload');
     elsif e.id is null then raise exception 'cannot delete nonexistent entity' using errcode='22023'; end if;
   end loop;
   if reorder and operation<>'initialize' then
     expected_revision:=case when operation='review_proposal' then proposal.base_revision else coalesce((p_payload->>'expectedRevision')::bigint,-1) end;
     if expected_revision<>d.draft_revision then conflicts:=conflicts||jsonb_build_array(jsonb_build_object('id','__order__','expectedVersion',expected_revision,'actualVersion',d.draft_revision)); end if;
   end if;
   if jsonb_array_length(conflicts)>0 then result:=jsonb_build_object('status','conflict','documentRevision',d.draft_revision,'conflicts',conflicts);
   else
     for change in select value from jsonb_array_elements(changes) loop
       select * into e from public.collab_entities where document_id=d.id and id=change->>'id';
       audit:=audit||jsonb_build_array(jsonb_build_object('id',change->>'id','before',case when e.id is null then null else collab_private.entity_json(e) end,'after',change->'payload'));
       insert into public.collab_entities(document_id,id,payload,version,deleted,updated_by)
       values(d.id,change->>'id',coalesce(nullif(change->'payload','null'::jsonb),e.payload),coalesce(e.version,0)+1,change->'payload' is null or change->'payload'='null'::jsonb,actor)
       on conflict(document_id,id) do update set payload=excluded.payload,version=excluded.version,deleted=excluded.deleted,updated_by=actor,updated_at=now();
     end loop;
   end if;
 elsif operation='publish' then
   if coalesce((p_payload->>'expectedRevision')::bigint,-1)<>d.draft_revision then result:=jsonb_build_object('status','conflict','documentRevision',d.draft_revision,'conflicts','[]'::jsonb);
   else
     if length(trim(summary))=0 then raise exception 'publication summary required' using errcode='22023'; end if;
     perform collab_private.validate_document(d.id);
     insert into public.collab_releases(document_id,version,draft_revision,payload,summary,created_by)
     select d.id,coalesce((select max(version) from public.collab_releases where document_id=d.id),0)+1,d.draft_revision,
       jsonb_build_object('schemaVersion',1,'document',collab_private.document_json(d),'entities',jsonb_agg(collab_private.entity_json(x) order by x.id)),summary,actor
     from public.collab_entities x where document_id=d.id and not deleted returning id into release_id;
     update public.collab_documents set published_release_id=release_id where id=d.id;
   end if;
 elsif operation='restore' then
   if coalesce((p_payload->>'expectedRevision')::bigint,-1)<>d.draft_revision then result:=jsonb_build_object('status','conflict','documentRevision',d.draft_revision,'conflicts','[]'::jsonb);
   else
     select * into strict r from public.collab_releases where document_id=d.id and id=(p_payload->>'releaseId')::uuid;
     select coalesce(jsonb_agg(collab_private.entity_json(x)),'[]') into old_entities from public.collab_entities x where document_id=d.id;
     update public.collab_entities set deleted=true,version=version+1,updated_by=actor,updated_at=now() where document_id=d.id and not deleted;
     for change in select value from jsonb_array_elements(r.payload->'entities') loop
       insert into public.collab_entities(document_id,id,payload,version,deleted,updated_by) values(d.id,change->>'id',change->'payload',1,false,actor)
       on conflict(document_id,id) do update set payload=excluded.payload,deleted=false,version=public.collab_entities.version+1,updated_by=actor,updated_at=now();
     end loop;
     update public.collab_documents set rotation_id=r.payload->'document'->>'rotationId' where id=d.id;
     audit:=jsonb_build_object('releaseId',r.id,'before',old_entities,'after',r.payload->'entities');
   end if;
 elsif operation='member' then
   if p_payload->>'role' is null then delete from public.collab_members where document_id=d.id and user_id=(p_payload->>'userId')::uuid;
   elsif p_payload->>'role' in ('editor','publisher') then insert into public.collab_members(document_id,user_id,role) values(d.id,(p_payload->>'userId')::uuid,p_payload->>'role') on conflict(document_id,user_id) do update set role=excluded.role;
   else raise exception 'invalid member role' using errcode='22023'; end if;
   audit:=p_payload;
 elsif operation in ('metadata','settings') then
   if p_payload->>'visibility' is not null and p_payload->>'visibility' not in ('public','members') then raise exception 'invalid visibility' using errcode='22023'; end if;
   if p_payload->>'rotationId' is not null and length(p_payload->>'rotationId') not between 1 and 200 then raise exception 'invalid rotation id' using errcode='22023'; end if;
   update public.collab_documents set visibility=coalesce(p_payload->>'visibility',visibility),rotation_id=coalesce(p_payload->>'rotationId',rotation_id) where id=d.id;
   audit:=p_payload;
 elsif operation='propose' then
   if length(trim(coalesce(p_payload->>'message',''))) not between 1 and 2000 or jsonb_typeof(p_payload->'changes') is distinct from 'array' or jsonb_array_length(p_payload->'changes') not between 1 and 100 then raise exception 'invalid proposal' using errcode='22023'; end if;
   if (select count(*) from public.collab_proposals where document_id=d.id and author_id=actor and status='pending')>=20 then raise exception 'too many pending proposals' using errcode='54000'; end if;
   insert into public.collab_proposals(document_id,author_id,message,changes,base_revision)
   values(d.id,actor,p_payload->>'message',p_payload->'changes',coalesce((p_payload->>'expectedRevision')::bigint,
     case when v_role='viewer' then (select draft_revision from public.collab_releases where id=d.published_release_id) else d.draft_revision end,0));
 elsif operation='review_proposal' then null;
 elsif operation='source_run' then
   if length(coalesce(p_payload->>'source','')) not between 1 and 200 or p_payload->>'status' not in ('running','succeeded','failed') or jsonb_typeof(coalesce(p_payload->'changes','[]')) is distinct from 'array' or jsonb_array_length(coalesce(p_payload->'changes','[]'))>2000 then raise exception 'invalid source run' using errcode='22023'; end if;
   insert into public.collab_source_runs(document_id,source,status,summary,changes,created_by) values(d.id,p_payload->>'source',p_payload->>'status',summary,coalesce(p_payload->'changes','[]'),actor);
   update public.collab_documents set needs_review=true where id=d.id and jsonb_array_length(coalesce(p_payload->'changes','[]'))>0;
 elsif operation='source_review' then
   update public.collab_source_runs set reviewed_by=actor,reviewed_at=now() where document_id=d.id and id=(p_payload->>'runId')::uuid;
   if not found then raise exception 'source run not found' using errcode='22023'; end if;
   update public.collab_documents set needs_review=exists(select 1 from public.collab_source_runs s where s.document_id=d.id and s.reviewed_at is null and jsonb_array_length(s.changes)>0) where id=d.id;
 else raise exception 'unknown command' using errcode='22023'; end if;
 if result is null then
   if operation='review_proposal' then update public.collab_proposals set status=p_payload->>'status',reviewed_by=actor,review_message=left(p_payload->>'message',2000),reviewed_at=now(),
     review_selection=case when selective_review then p_payload->'selection' else null end where id=proposal.id; end if;
   -- Membership/proposals/source bookkeeping do not invalidate draft publication checks.
   update public.collab_documents set draft_revision=draft_revision+case when operation in ('save','initialize','restore','metadata','settings') or (operation='review_proposal' and p_payload->>'status'='accepted') then 1 else 0 end,updated_at=now() where id=d.id returning * into d;
   insert into public.collab_events(document_id,actor_id,operation,revision,summary,changes) values(d.id,actor,operation,d.draft_revision,summary,audit);
   result:=jsonb_build_object('status','ok','documentRevision',d.draft_revision,'releaseId',release_id);
 end if;
 insert into public.collab_requests(actor_id,request_id,document_id,operation,input,response) values(actor,p_request_id,d.id,operation,p_payload,result);
 return result;
end;
$$;

create or replace function collab_private.manage_document(p_document_id text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_role text; result jsonb;
begin
 v_role:=collab_private.role_for(p_document_id);
 if auth.uid() is null or v_role='viewer' then raise exception 'management access denied' using errcode='42501'; end if;
 select jsonb_build_object(
  'members',coalesce((select jsonb_agg(jsonb_build_object('userId',m.user_id,'role',m.role,'nickname',p.nickname)) from public.collab_members m join public.app_profiles p on p.user_id=m.user_id where m.document_id=p_document_id),'[]'),
  'releases',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'version',r.version,'summary',r.summary,'createdAt',r.created_at,'createdBy',r.created_by,'payload',r.payload) order by r.version desc) from (select * from public.collab_releases where document_id=p_document_id order by version desc limit 50) r),'[]'),
  'events',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'actorId',e.actor_id,'operation',e.operation,'documentRevision',e.revision,'summary',e.summary,'changes',e.changes,'createdAt',e.created_at) order by e.created_at desc) from (select * from public.collab_events where document_id=p_document_id order by created_at desc limit 100) e),'[]'),
  'proposals',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'createdBy',p.author_id,'message',p.message,'changes',p.changes,'reviewSelection',p.review_selection,'status',p.status,'reviewMessage',p.review_message,'createdAt',p.created_at,'reviewedAt',p.reviewed_at) order by p.created_at desc) from (select * from public.collab_proposals where document_id=p_document_id order by created_at desc limit 100) p),'[]'),
  'sourceRuns',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'source',s.source,'status',s.status,'summary',s.summary,'changes',s.changes,'reviewedAt',s.reviewed_at,'createdAt',s.created_at) order by s.created_at desc) from (select * from public.collab_source_runs where document_id=p_document_id order by created_at desc limit 100) s),'[]')
 ) into result;
 return result;
end;
$$;

create or replace function collab_private.document_history(p_document_id text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
 if not collab_private.can_read(p_document_id) then raise exception 'document access denied' using errcode='42501'; end if;
 return jsonb_build_object(
  'releases',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'version',r.version,'summary',r.summary,'createdAt',r.created_at,'payload',r.payload) order by r.version desc)
    from (select * from public.collab_releases where document_id=p_document_id order by version desc limit 12) r),'[]'),
  'proposals',case when auth.uid() is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'message',p.message,'changes',p.changes,'reviewSelection',p.review_selection,'status',p.status,'reviewMessage',p.review_message,'createdAt',p.created_at,'reviewedAt',p.reviewed_at) order by p.created_at desc)
    from (select * from public.collab_proposals where document_id=p_document_id and author_id=auth.uid() order by created_at desc limit 20) p),'[]') end
 );
end;
$$;
