-- Collaborative source of truth. Apply after schema.sql / appearance catalog migration.
-- Privileged code lives outside the exposed public schema. Public RPC wrappers are invokers.
create schema if not exists collab_private;
revoke all on schema collab_private from public;
grant usage on schema collab_private to anon, authenticated;

create table if not exists public.collab_documents (
  id text primary key,
  kind text not null check (kind in ('tier', 'alliance')),
  title text not null,
  mode text not null,
  rotation_id text,
  visibility text not null default 'public' check (visibility in ('public','members')),
  draft_revision bigint not null default 0 check (draft_revision >= 0),
  published_release_id uuid,
  needs_review boolean not null default false,
  updated_at timestamptz not null default now()
);
create table if not exists public.collab_members (
  document_id text not null references public.collab_documents(id) on delete cascade,
  user_id uuid not null references public.app_profiles(user_id) on delete cascade,
  role text not null check (role in ('editor','publisher')),
  primary key (document_id,user_id)
);
create index if not exists collab_members_user_idx on public.collab_members(user_id);
create table if not exists public.collab_entities (
  document_id text not null references public.collab_documents(id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  payload jsonb not null,
  version bigint not null default 1 check (version > 0),
  deleted boolean not null default false,
  updated_by uuid references public.app_profiles(user_id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (document_id,id)
);
create table if not exists public.collab_releases (
  id uuid primary key default gen_random_uuid(),
  document_id text not null references public.collab_documents(id) on delete cascade,
  version bigint not null check (version > 0),
  draft_revision bigint not null,
  payload jsonb not null,
  summary text not null,
  created_by uuid references public.app_profiles(user_id) on delete set null,
  created_at timestamptz not null default now(),
  unique(document_id,version),
  unique(document_id,id)
);
-- The composite FK prevents a document pointer from referencing another document's release.
alter table public.collab_documents drop constraint if exists collab_documents_release_fk;
alter table public.collab_documents add constraint collab_documents_release_fk
  foreign key (id,published_release_id) references public.collab_releases(document_id,id);
create table if not exists public.collab_events (
  id uuid primary key default gen_random_uuid(),
  document_id text not null references public.collab_documents(id) on delete cascade,
  actor_id uuid references public.app_profiles(user_id) on delete set null,
  operation text not null,
  revision bigint not null,
  summary text not null default '',
  changes jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index if not exists collab_events_document_date_idx on public.collab_events(document_id,created_at desc);
create table if not exists public.collab_requests (
  actor_id uuid not null references public.app_profiles(user_id) on delete cascade,
  request_id uuid not null,
  document_id text not null references public.collab_documents(id) on delete cascade,
  operation text not null,
  input jsonb not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key(actor_id,request_id)
);
create index if not exists collab_requests_document_idx on public.collab_requests(document_id);
create table if not exists public.collab_proposals (
  id uuid primary key default gen_random_uuid(),
  document_id text not null references public.collab_documents(id) on delete cascade,
  author_id uuid references public.app_profiles(user_id) on delete set null,
  message text not null,
  changes jsonb not null,
  base_revision bigint not null,
  status text not null default 'pending' check (status in ('pending','accepted','rejected')),
  reviewed_by uuid references public.app_profiles(user_id) on delete set null,
  review_message text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists collab_proposals_document_status_idx on public.collab_proposals(document_id,status);
create table if not exists public.collab_source_runs (
  id uuid primary key default gen_random_uuid(),
  document_id text not null references public.collab_documents(id) on delete cascade,
  source text not null,
  status text not null check (status in ('running','succeeded','failed')),
  summary text not null default '',
  changes jsonb not null default '[]',
  created_by uuid references public.app_profiles(user_id) on delete set null,
  created_at timestamptz not null default now(),
  reviewed_by uuid references public.app_profiles(user_id) on delete set null,
  reviewed_at timestamptz
);
create index if not exists collab_source_runs_document_date_idx on public.collab_source_runs(document_id,created_at desc);
alter table public.user_content_settings add column if not exists version bigint not null default 1;
create table if not exists public.user_settings_requests (
  user_id uuid not null references public.app_profiles(user_id) on delete cascade,
  request_id uuid not null,
  content_key text not null,
  input jsonb not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key(user_id,request_id)
);

insert into public.collab_documents(id,kind,title,mode,rotation_id) values
 ('tier-pve','tier','PVE 티어리스트','pve',null),
 ('tier-pvp','tier','PVP 티어리스트','pvp',null),
 ('alliance-abx','alliance','ABX 추천표','ABX','2026-05-15'),
 ('alliance-abl','alliance','ABL 추천표','ABL','2026-05-15')
on conflict(id) do nothing;

create or replace function collab_private.role_for(p_document_id text) returns text
language sql stable security definer set search_path = '' as $$
 select case when auth.uid() is null then 'viewer'
 when exists(select 1 from public.app_profiles where user_id=auth.uid() and role='admin') then 'admin'
 else coalesce((select role from public.collab_members where document_id=p_document_id and user_id=auth.uid()),'viewer') end;
$$;
create or replace function collab_private.can_read(p_document_id text) returns boolean
language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.collab_documents where id=p_document_id
   and (visibility='public' or (auth.uid() is not null and exists(select 1 from public.app_profiles where user_id=auth.uid()))));
$$;
create or replace function collab_private.entity_json(p public.collab_entities) returns jsonb
language sql immutable set search_path = '' as $$
 select jsonb_build_object('id',p.id,'payload',p.payload,'version',p.version,'deleted',p.deleted,'updatedBy',p.updated_by,'updatedAt',p.updated_at);
$$;
create or replace function collab_private.document_json(p public.collab_documents) returns jsonb
language sql immutable set search_path = '' as $$
 select jsonb_build_object('id',p.id,'kind',p.kind,'title',p.title,'mode',p.mode,'rotationId',p.rotation_id,
 'visibility',p.visibility,'draftRevision',p.draft_revision,'publishedReleaseId',p.published_release_id,'needsReview',p.needs_review,'updatedAt',p.updated_at);
$$;

-- Drafts permit unresolved character references, but never malformed domain shapes.
create or replace function collab_private.validate_payload(p_kind text,p jsonb,p_publish boolean default false) returns void
language plpgsql set search_path = '' as $$
declare m jsonb; t text:=p->>'type';
begin
 if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>65536 then raise exception 'invalid entity payload' using errcode='22023'; end if;
 if p_kind='tier' and t='tier-group' then
   if length(coalesce(p->>'title','')) not between 1 and 100 or jsonb_typeof(p->'position') is distinct from 'number' then raise exception 'invalid tier group' using errcode='22023'; end if;
 elsif p_kind='tier' and t='tier-entry' then
   if length(coalesce(p->>'tierId','')) not between 1 and 200 or jsonb_typeof(p->'position') is distinct from 'number'
      or coalesce(p->>'combatType','') not in ('Combat','Blast','Speed','Universal','Unknown')
      or length(coalesce(p->>'note',''))>2000 then raise exception 'invalid tier entry' using errcode='22023'; end if;
   if p_publish and not exists(select 1 from public.character_appearances where id=p->>'appearanceId' and character_id=p->>'characterId') then
     raise exception 'unresolved character / appearance: % / %',p->>'characterId',p->>'appearanceId' using errcode='22023'; end if;
   if p_publish and coalesce(p->>'ctpId','') not in ('rage','competition','insight','liberation','conquest','greed','judgement','energy','destruction','authority','regeneration','refinement','transcendence','patience','ultimate-obelisk') then raise exception 'unknown tier equipment' using errcode='22023'; end if;
 elsif p_kind='alliance' and t='battle-team' then
   if coalesce(p->>'roundNo','') !~ '^[0-9]+$' or (p->>'roundNo')::int not between 1 and 28
      or coalesce(p->>'teamKind','') not in ('tagPlay','soloDeal') or jsonb_typeof(p->'members') is distinct from 'array'
      or jsonb_array_length(p->'members')<>3 then raise exception 'invalid 3-person battle team' using errcode='22023'; end if;
   for m in select value from jsonb_array_elements(p->'members') loop
     if jsonb_typeof(m) is distinct from 'object' or coalesce(m->>'role','') not in ('dealer','buffer') then raise exception 'invalid member role' using errcode='22023'; end if;
     if p_publish and not exists(select 1 from public.character_appearances where id=m->>'appearanceId' and character_id=m->>'characterId') then
       raise exception 'unresolved battle appearance: %',m->>'appearanceId' using errcode='22023'; end if;
     if p_publish and coalesce(m->>'ctpId','') not in ('rage','competition','insight','liberation','conquest','greed','judgement','energy','destruction','authority','regeneration','refinement','transcendence','patience','ultimate-obelisk') then raise exception 'unknown battle equipment: %',m->>'ctpId' using errcode='22023'; end if;
   end loop;
   if p_publish and (select count(distinct value->>'characterId') from jsonb_array_elements(p->'members'))<>3 then
     raise exception 'duplicate battle character' using errcode='22023'; end if;
 elsif p_kind='alliance' and t='battle-condition' then
   if coalesce(p->>'roundNo','') !~ '^[0-9]+$' or (p->>'roundNo')::int not between 1 and 28
      or jsonb_typeof(p->'condition') is distinct from 'object'
      or jsonb_typeof(p->'condition'->'restrictions') is distinct from 'array' then raise exception 'invalid battle condition' using errcode='22023'; end if;
   if jsonb_array_length(p->'condition'->'restrictions') not between 1 and 10
      or exists(select 1 from jsonb_array_elements_text(p->'condition'->'restrictions') x where x not in ('No Restrictions','Combat','Blast','Speed','Universal','Hero','Villain','Neutral','Male','Female','Other','Human','Alien','Mutant','Inhuman'))
      or (p->'condition' ? 'requiredTags' and jsonb_typeof(p->'condition'->'requiredTags') is distinct from 'array') then raise exception 'invalid battle restrictions' using errcode='22023'; end if;
 else raise exception 'entity kind does not match document' using errcode='22023'; end if;
end;
$$;

create or replace function collab_private.validate_document(p_document_id text) returns void
language plpgsql set search_path = '' as $$
declare d public.collab_documents; e public.collab_entities; m jsonb; a public.character_appearances; c jsonb; restriction text;
begin
 select * into strict d from public.collab_documents where id=p_document_id;
 if not exists(select 1 from public.collab_entities where document_id=d.id and not deleted) then raise exception 'empty document cannot be published' using errcode='22023'; end if;
 for e in select * from public.collab_entities where document_id=d.id and not deleted loop
   perform collab_private.validate_payload(d.kind,e.payload,true);
   if e.payload->>'type'='tier-entry' and not exists(select 1 from public.collab_entities g where g.document_id=d.id and g.id=e.payload->>'tierId' and not g.deleted and g.payload->>'type'='tier-group') then
     raise exception 'missing tier group for %',e.id using errcode='22023'; end if;
   if e.payload->>'type'='battle-team' then
     select payload->'condition' into c from public.collab_entities where document_id=d.id and not deleted and payload->>'type'='battle-condition' and payload->>'roundNo'=e.payload->>'roundNo';
     if c is null then raise exception 'missing round condition for %',e.id using errcode='22023'; end if;
     for m in select value from jsonb_array_elements(e.payload->'members') loop
       select * into strict a from public.character_appearances where id=m->>'appearanceId';
       if coalesce(c->>'recommendedType','Any')<>'Any' and a.combat_type is distinct from c->>'recommendedType' then raise exception 'battle recommended type restriction: %',e.id using errcode='22023'; end if;
       if coalesce(c->>'requiredAlignment','Any')<>'Any' and a.side is distinct from c->>'requiredAlignment' then raise exception 'battle alignment restriction: %',e.id using errcode='22023'; end if;
       if coalesce(c->>'requiredGender','Any')<>'Any' and a.gender is distinct from c->>'requiredGender' then raise exception 'battle gender restriction: %',e.id using errcode='22023'; end if;
       for restriction in select jsonb_array_elements_text(c->'restrictions') loop
         if restriction='No Restrictions' then continue;
         elsif restriction in ('Combat','Blast','Speed','Universal') then
           if a.combat_type is distinct from restriction then raise exception 'battle combat restriction: %',e.id using errcode='22023'; end if;
         elsif restriction in ('Hero','Villain','Neutral') then
           if a.side is distinct from restriction then raise exception 'battle alignment restriction: %',e.id using errcode='22023'; end if;
         elsif restriction in ('Male','Female','Other') then
           if a.gender is distinct from restriction then raise exception 'battle gender restriction: %',e.id using errcode='22023'; end if;
         elsif restriction in ('Human','Alien','Mutant','Inhuman') then
           if a.species is distinct from restriction then raise exception 'battle species restriction: %',e.id using errcode='22023'; end if;
         else raise exception 'unknown battle restriction: %',restriction using errcode='22023'; end if;
       end loop;
       for restriction in select jsonb_array_elements_text(coalesce(c->'requiredTags','[]'::jsonb)) loop
         if not restriction=any(a.tags) then raise exception 'battle tag restriction: %',e.id using errcode='22023'; end if;
       end loop;
     end loop;
   end if;
 end loop;
 if d.kind='tier' and exists(select 1 from public.collab_entities where document_id=d.id and not deleted and payload->>'type'='tier-entry' group by payload->>'characterId',payload->>'appearanceId' having count(*)>1) then raise exception 'duplicate tier appearance' using errcode='22023'; end if;
 if d.kind='tier' and exists(select 1 from public.collab_entities where document_id=d.id and not deleted and payload->>'type'='tier-group' group by trim(payload->>'title') having count(*)>1) then raise exception 'duplicate tier group title' using errcode='22023'; end if;
 if d.kind='tier' and exists(select 1 from public.collab_entities where document_id=d.id and not deleted group by payload->>'type',payload->>'tierId',payload->>'combatType',payload->'position' having count(*)>1) then raise exception 'duplicate tier position' using errcode='22023'; end if;
 if d.kind='alliance' and exists(select 1 from public.collab_entities where document_id=d.id and not deleted group by payload->>'type',payload->>'roundNo',payload->>'teamKind' having count(*)>1) then raise exception 'duplicate battle round / team' using errcode='22023'; end if;
end;
$$;

create or replace function collab_private.read_document(p_document_id text,p_mode text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d public.collab_documents; r public.collab_releases; v_role text; entries jsonb;
begin
 select * into strict d from public.collab_documents where id=p_document_id;
 v_role:=collab_private.role_for(d.id);
 if not collab_private.can_read(d.id) then raise exception 'document access denied' using errcode='42501'; end if;
 if p_mode not in ('draft','published') then raise exception 'invalid read mode' using errcode='22023'; end if;
 if p_mode='draft' then
   if auth.uid() is null or v_role='viewer' then raise exception 'draft access denied' using errcode='42501'; end if;
   select coalesce(jsonb_agg(collab_private.entity_json(e) order by e.id),'[]') into entries from public.collab_entities e where document_id=d.id;
 else
   select * into r from public.collab_releases where id=d.published_release_id and document_id=d.id;
   entries:=coalesce(r.payload->'entities','[]'::jsonb);
 end if;
 -- Published readers receive only the released revision; draft activity stays private.
 return jsonb_build_object('document',case when p_mode='published' and v_role='viewer' then
   collab_private.document_json(d)||jsonb_build_object('draftRevision',coalesce(r.draft_revision,0),'needsReview',false)
   else collab_private.document_json(d) end,'role',v_role,'entities',entries,
   'release',case when r.id is null then null else jsonb_build_object('id',r.id,'version',r.version,'summary',r.summary,'createdAt',r.created_at) end);
end;
$$;
create or replace function public.collab_read(p_document_id text,p_mode text default 'published') returns jsonb
language sql stable security invoker set search_path = '' as $$ select collab_private.read_document(p_document_id,p_mode); $$;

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
  'proposals',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'createdBy',p.author_id,'message',p.message,'changes',p.changes,'status',p.status,'reviewMessage',p.review_message,'createdAt',p.created_at,'reviewedAt',p.reviewed_at) order by p.created_at desc) from (select * from public.collab_proposals where document_id=p_document_id order by created_at desc limit 100) p),'[]'),
  'sourceRuns',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'source',s.source,'status',s.status,'summary',s.summary,'changes',s.changes,'reviewedAt',s.reviewed_at,'createdAt',s.created_at) order by s.created_at desc) from (select * from public.collab_source_runs where document_id=p_document_id order by created_at desc limit 100) s),'[]')
 ) into result;
 return result;
end;
$$;
create or replace function public.collab_manage(p_document_id text) returns jsonb
language sql stable security invoker set search_path = '' as $$ select collab_private.manage_document(p_document_id); $$;

create or replace function collab_private.command(p_document_id text,p_operation text,p_payload jsonb,p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d public.collab_documents; e public.collab_entities; r public.collab_releases; req public.collab_requests;
 actor uuid:=auth.uid(); v_role text; result jsonb; changes jsonb; change jsonb; conflicts jsonb:='[]'; audit jsonb:='[]';
 summary text:=coalesce(p_payload->>'summary',''); proposal public.collab_proposals; operation text:=p_operation; release_id uuid; old_entities jsonb; reorder boolean:=false; expected_revision bigint;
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
   if p_payload->>'status'='accepted' then changes:=proposal.changes;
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
   if operation='review_proposal' then update public.collab_proposals set status=p_payload->>'status',reviewed_by=actor,review_message=left(p_payload->>'message',2000),reviewed_at=now() where id=proposal.id; end if;
   -- Membership/proposals/source bookkeeping do not invalidate draft publication checks.
   update public.collab_documents set draft_revision=draft_revision+case when operation in ('save','initialize','restore','metadata','settings') or (operation='review_proposal' and p_payload->>'status'='accepted') then 1 else 0 end,updated_at=now() where id=d.id returning * into d;
   insert into public.collab_events(document_id,actor_id,operation,revision,summary,changes) values(d.id,actor,operation,d.draft_revision,summary,audit);
   result:=jsonb_build_object('status','ok','documentRevision',d.draft_revision,'releaseId',release_id);
 end if;
 insert into public.collab_requests(actor_id,request_id,document_id,operation,input,response) values(actor,p_request_id,d.id,operation,p_payload,result);
 return result;
end;
$$;
create or replace function public.collab_command(p_document_id text,p_operation text,p_payload jsonb,p_request_id uuid) returns jsonb
language sql security invoker set search_path = '' as $$ select collab_private.command(p_document_id,p_operation,p_payload,p_request_id); $$;

create or replace function collab_private.save_user_settings(p_content_key text,p_settings jsonb,p_expected_version bigint,p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor uuid:=auth.uid(); current_row public.user_content_settings; req public.user_settings_requests; request_input jsonb; result jsonb;
begin
 if actor is null then raise exception 'sign in required' using errcode='42501'; end if;
 if length(coalesce(p_content_key,'')) not between 1 and 200 or p_settings is null or octet_length(p_settings::text)>1048576 or p_expected_version<0 or p_expected_version is null or p_request_id is null then raise exception 'invalid personal settings' using errcode='22023'; end if;
 -- Lock the owner row even before the first setting exists; no read/insert race.
 perform 1 from public.app_profiles where user_id=actor for update;
 if not found then raise exception 'profile required' using errcode='42501'; end if;
 request_input:=jsonb_build_object('settings',p_settings,'expectedVersion',p_expected_version);
 select * into req from public.user_settings_requests where user_id=actor and request_id=p_request_id;
 if found then
   if req.content_key<>p_content_key or req.input<>request_input then raise exception 'request id reused' using errcode='22023'; end if;
   return req.response;
 end if;
 select * into current_row from public.user_content_settings where user_id=actor and content_key=p_content_key;
 if coalesce(current_row.version,0)<>p_expected_version then result:=jsonb_build_object('status','conflict','version',coalesce(current_row.version,0),'settings',current_row.settings,'updatedAt',current_row.updated_at);
 else
   insert into public.user_content_settings(user_id,content_key,settings,version,updated_at) values(actor,p_content_key,p_settings,p_expected_version+1,now())
   on conflict(user_id,content_key) do update set settings=excluded.settings,version=excluded.version,updated_at=excluded.updated_at returning * into current_row;
   result:=jsonb_build_object('status','ok','version',current_row.version,'settings',current_row.settings,'updatedAt',current_row.updated_at);
 end if;
 insert into public.user_settings_requests(user_id,request_id,content_key,input,response) values(actor,p_request_id,p_content_key,request_input,result);
 return result;
end;
$$;
create or replace function public.user_settings_save(p_content_key text,p_settings jsonb,p_expected_version bigint,p_request_id uuid) returns jsonb
language sql security invoker set search_path = '' as $$ select collab_private.save_user_settings(p_content_key,p_settings,p_expected_version,p_request_id); $$;

-- RLS is defense in depth; clients cannot bypass RPC validation with table DML.
alter table public.collab_documents enable row level security;
alter table public.collab_members enable row level security;
alter table public.collab_entities enable row level security;
alter table public.collab_releases enable row level security;
alter table public.collab_events enable row level security;
alter table public.collab_requests enable row level security;
alter table public.collab_proposals enable row level security;
alter table public.collab_source_runs enable row level security;
alter table public.user_settings_requests enable row level security;
drop policy if exists collab_documents_read on public.collab_documents;
drop policy if exists collab_members_read on public.collab_members;
drop policy if exists collab_entities_read on public.collab_entities;
drop policy if exists collab_releases_read on public.collab_releases;
drop policy if exists collab_events_read on public.collab_events;
drop policy if exists collab_proposals_read on public.collab_proposals;
drop policy if exists collab_source_runs_read on public.collab_source_runs;
create policy collab_documents_read on public.collab_documents for select to anon,authenticated using(collab_private.can_read(id));
create policy collab_members_read on public.collab_members for select to authenticated using(collab_private.role_for(document_id)<>'viewer');
create policy collab_entities_read on public.collab_entities for select to authenticated using(collab_private.role_for(document_id)<>'viewer');
create policy collab_releases_read on public.collab_releases for select to anon,authenticated using(collab_private.can_read(document_id));
create policy collab_events_read on public.collab_events for select to authenticated using(collab_private.role_for(document_id)<>'viewer');
create policy collab_proposals_read on public.collab_proposals for select to authenticated using(author_id=(select auth.uid()) or collab_private.role_for(document_id)<>'viewer');
create policy collab_source_runs_read on public.collab_source_runs for select to authenticated using(collab_private.role_for(document_id)<>'viewer');
revoke all on public.collab_documents,public.collab_members,public.collab_entities,public.collab_releases,public.collab_events,public.collab_requests,public.collab_proposals,public.collab_source_runs,public.user_settings_requests from anon,authenticated;
grant select on public.collab_releases to anon,authenticated;
grant select on public.collab_members,public.collab_entities,public.collab_events,public.collab_proposals,public.collab_source_runs to authenticated;
-- Documents deliberately have no direct SELECT grant: public RPC masks draft metadata.
drop policy if exists "own content settings" on public.user_content_settings;
drop policy if exists "own content settings read" on public.user_content_settings;
create policy "own content settings read" on public.user_content_settings for select to authenticated using(user_id=(select auth.uid()));
revoke insert,update,delete,truncate,references,trigger on public.user_content_settings from anon,authenticated;
grant select on public.user_content_settings to authenticated;

revoke all on all functions in schema collab_private from public,anon,authenticated;
grant execute on function collab_private.role_for(text),collab_private.can_read(text),collab_private.read_document(text,text) to anon,authenticated;
grant execute on function collab_private.manage_document(text),collab_private.command(text,text,jsonb,uuid),collab_private.save_user_settings(text,jsonb,bigint,uuid) to authenticated;
revoke all on function public.collab_read(text,text),public.collab_manage(text),public.collab_command(text,text,jsonb,uuid),public.user_settings_save(text,jsonb,bigint,uuid) from public,anon,authenticated;
grant execute on function public.collab_read(text,text) to anon,authenticated;
grant execute on function public.collab_manage(text),public.collab_command(text,text,jsonb,uuid),public.user_settings_save(text,jsonb,bigint,uuid) to authenticated;

-- Private Broadcast carries identifiers only. Browser writes to realtime are not granted.
create or replace function collab_private.broadcast_document() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
 if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
   perform realtime.send(jsonb_build_object('documentId',new.id,'revision',new.draft_revision,'publishedReleaseId',new.published_release_id),'changed','doc:'||new.id,true);
 end if;
 return null;
end;
$$;
revoke all on function collab_private.broadcast_document() from public,anon,authenticated;
drop trigger if exists collab_document_broadcast on public.collab_documents;
create trigger collab_document_broadcast after update on public.collab_documents for each row execute function collab_private.broadcast_document();
do $$ begin
 if to_regclass('realtime.messages') is not null then
   execute 'drop policy if exists collab_draft_broadcast on realtime.messages';
   execute 'create policy collab_draft_broadcast on realtime.messages for select to authenticated using (extension = ''broadcast'' and (select auth.uid()) is not null and realtime.topic() like ''doc:%'' and collab_private.role_for(substring(realtime.topic() from 5)) <> ''viewer'')';
 end if;
end $$;


