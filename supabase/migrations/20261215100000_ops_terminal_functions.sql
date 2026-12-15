-- Terminal operations for the single admin (`npm run hub -- tier|content|board|ops ...`).
-- Only the database owner reaches this schema: the SQL editor, the Supabase connector, or the CLI
-- with DATABASE_URL. API roles have no usage on it, and PostgREST does not expose it.
-- Content writes go through public.collab_command as the admin profile, so the app's validation,
-- version checks, audit events and realtime notifications all still apply.
create schema if not exists ops;
revoke all on schema ops from public, anon, authenticated, service_role;
alter default privileges in schema ops revoke execute on functions from public;

create or replace function ops.doc(p_ref text) returns public.collab_documents
language plpgsql stable set search_path = '' as $$
declare d public.collab_documents; r text := lower(trim(coalesce(p_ref, '')));
begin
  select * into d from public.collab_documents
  where id in (r, 'tier-' || r, 'alliance-' || r) order by id = r desc limit 1;
  if d.id is null then
    raise exception 'unknown document "%" (%)', p_ref,
      (select string_agg(id, ', ' order by id) from public.collab_documents) using errcode = '22023';
  end if;
  return d;
end $$;

create or replace function ops.act_as_admin() returns uuid
language plpgsql set search_path = '' as $$
declare v_admin uuid; v_count int;
begin
  select count(*), (array_agg(user_id))[1] into v_count, v_admin from public.app_profiles where role = 'admin';
  if v_count <> 1 then
    raise exception 'ops expects exactly one admin profile, found %', v_count using errcode = '42501';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  return v_admin;
end $$;

-- Raw passthrough to the app's command RPC. Conflicts are raised so nothing half-applies silently.
create or replace function ops.command(p_doc text, p_operation text, p_payload jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare d public.collab_documents := ops.doc(p_doc); r jsonb;
begin
  perform ops.act_as_admin();
  r := public.collab_command(d.id, p_operation, p_payload, gen_random_uuid());
  if r->>'status' = 'conflict' then
    raise exception 'conflict on % (someone saved meanwhile, retry): %', d.id, r using errcode = '40001';
  end if;
  return r;
end $$;

-- changes: [{id, payload}] where payload null deletes. Versions are read at call time.
create or replace function ops.save(p_doc text, p_changes jsonb, p_summary text default 'CLI 수정') returns jsonb
language plpgsql set search_path = '' as $$
declare d public.collab_documents := ops.doc(p_doc); v_changes jsonb;
begin
  if jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes) = 0 then
    raise exception 'changes must be a non-empty array' using errcode = '22023';
  end if;
  select jsonb_agg(jsonb_build_object('id', c->>'id', 'payload', coalesce(c->'payload', 'null'::jsonb),
      'expectedVersion', coalesce(e.version, 0)))
    into v_changes
  from jsonb_array_elements(p_changes) c
  left join public.collab_entities e on e.document_id = d.id and e.id = c->>'id';
  return ops.command(d.id, 'save', jsonb_build_object('changes', v_changes,
    'expectedRevision', d.draft_revision, 'summary', coalesce(p_summary, '')));
end $$;

create or replace function ops.entity(p_doc text, p_id text) returns jsonb
language plpgsql stable set search_path = '' as $$
declare d public.collab_documents := ops.doc(p_doc); r jsonb;
begin
  select jsonb_build_object('id', e.id, 'version', e.version, 'deleted', e.deleted, 'payload', e.payload, 'updatedAt', e.updated_at)
    into r from public.collab_entities e where e.document_id = d.id and e.id = p_id;
  if r is null then raise exception 'no entity "%" in %', p_id, d.id using errcode = '22023'; end if;
  return r;
end $$;

create or replace function ops.set(p_doc text, p_id text, p_path text[], p_value jsonb, p_summary text default 'CLI 수정') returns jsonb
language plpgsql set search_path = '' as $$
declare d public.collab_documents := ops.doc(p_doc); v jsonb;
begin
  select payload into v from public.collab_entities where document_id = d.id and id = p_id and not deleted;
  if v is null then raise exception 'no entity "%" in %', p_id, d.id using errcode = '22023'; end if;
  return ops.save(d.id, jsonb_build_array(jsonb_build_object('id', p_id, 'payload', jsonb_set(v, p_path, p_value, true))), p_summary);
end $$;

create or replace function ops.publish(p_doc text, p_summary text) returns jsonb
language plpgsql set search_path = '' as $$
declare d public.collab_documents := ops.doc(p_doc);
begin
  return ops.command(d.id, 'publish', jsonb_build_object('expectedRevision', d.draft_revision, 'summary', coalesce(p_summary, '')));
end $$;

-- p_release: release uuid or version number.
create or replace function ops.restore(p_doc text, p_release text, p_summary text default 'CLI 복원') returns jsonb
language plpgsql set search_path = '' as $$
declare d public.collab_documents := ops.doc(p_doc); v_id uuid;
begin
  select id into v_id from public.collab_releases where document_id = d.id
    and (id::text = p_release or version::text = p_release);
  if v_id is null then raise exception 'no release "%" in %', p_release, d.id using errcode = '22023'; end if;
  return ops.command(d.id, 'restore', jsonb_build_object('expectedRevision', d.draft_revision, 'releaseId', v_id, 'summary', coalesce(p_summary, '')));
end $$;

-- Tier helpers -------------------------------------------------------------------------------

create or replace function ops.tier_group(p_doc text, p_ref text) returns text
language plpgsql stable set search_path = '' as $$
declare d public.collab_documents := ops.doc(p_doc);
  v_norm text := regexp_replace(lower(coalesce(p_ref, '')), '[^a-z0-9]', '', 'g'); v_id text;
begin
  select e.id into v_id from public.collab_entities e
  where e.document_id = d.id and not e.deleted and e.payload->>'type' = 'tier-group'
    and (e.id = p_ref or e.id in ('tier-' || v_norm, 'tier-' || v_norm || 'tier')
      or regexp_replace(lower(e.payload->>'title'), '[^a-z0-9]', '', 'g') in (v_norm, v_norm || 'tier'))
  order by e.id = p_ref desc limit 1;
  if v_id is null then
    raise exception 'unknown tier "%" in % (%)', p_ref, d.id,
      (select string_agg((payload->>'title') || '=' || id, ', ' order by (payload->>'position')::numeric)
       from public.collab_entities where document_id = d.id and not deleted and payload->>'type' = 'tier-group')
      using errcode = '22023';
  end if;
  return v_id;
end $$;

-- Each ref is an entry id, an appearance id, or a character id that has exactly one entry.
create or replace function ops.tier_entries(p_doc text, p_refs text[]) returns text[]
language plpgsql stable set search_path = '' as $$
declare d public.collab_documents := ops.doc(p_doc); v_ref text; v_ids text[]; v_out text[] := '{}';
begin
  foreach v_ref in array coalesce(p_refs, '{}') loop
    select array_agg(e.id order by e.id) into v_ids from public.collab_entities e
    where e.document_id = d.id and not e.deleted and e.payload->>'type' = 'tier-entry'
      and (e.id = v_ref or e.payload->>'appearanceId' = v_ref);
    if v_ids is null then
      select array_agg(e.id order by e.id) into v_ids from public.collab_entities e
      where e.document_id = d.id and not e.deleted and e.payload->>'type' = 'tier-entry' and e.payload->>'characterId' = v_ref;
    end if;
    if v_ids is null then raise exception '"%" is not in %', v_ref, d.id using errcode = '22023'; end if;
    if cardinality(v_ids) > 1 then
      raise exception '"%" matches % entries in %: % (pick one)', v_ref, cardinality(v_ids), d.id,
        (select string_agg(e.id || '=' || (e.payload->>'appearanceId') || '@' || (e.payload->>'tierId'), ', ')
         from public.collab_entities e where e.document_id = d.id and e.id = any(v_ids)) using errcode = '22023';
    end if;
    if v_ids[1] = any(v_out) then raise exception '"%" listed twice', v_ref using errcode = '22023'; end if;
    v_out := v_out || v_ids;
  end loop;
  if cardinality(v_out) = 0 then raise exception 'no entries given' using errcode = '22023'; end if;
  return v_out;
end $$;

-- n new positions inside p_tier. p_at: end | top | before:<ref> | after:<ref>.
create or replace function ops.tier_slots(p_doc text, p_tier text, p_n int, p_at text default 'end', p_exclude text[] default '{}')
returns numeric[]
language plpgsql stable set search_path = '' as $$
declare d public.collab_documents := ops.doc(p_doc); v_anchor_id text; v_anchor numeric; v_lo numeric; v_hi numeric;
  v_at text := coalesce(nullif(p_at, ''), 'end'); v_pos numeric[]; v_out numeric[] := '{}'; i int;
begin
  select coalesce(array_agg((e.payload->>'position')::numeric order by (e.payload->>'position')::numeric), '{}') into v_pos
  from public.collab_entities e where e.document_id = d.id and not e.deleted and e.payload->>'type' = 'tier-entry'
    and e.payload->>'tierId' = p_tier and not (e.id = any(p_exclude));
  if v_at = 'end' then
    v_lo := coalesce(v_pos[cardinality(v_pos)], 0);
    for i in 1..p_n loop v_out := v_out || (v_lo + 1024 * i); end loop;
  elsif v_at = 'top' then
    v_hi := coalesce(v_pos[1], 1024 * (p_n + 1));
    for i in 1..p_n loop v_out := v_out || (v_hi - 1024 * (p_n + 1 - i)); end loop;
  elsif v_at ~ '^(before|after):.+' then
    v_anchor_id := (ops.tier_entries(d.id, array[substring(v_at from position(':' in v_at) + 1)]))[1];
    select (e.payload->>'position')::numeric into v_anchor from public.collab_entities e
    where e.document_id = d.id and e.id = v_anchor_id and e.payload->>'tierId' = p_tier and not (e.id = any(p_exclude));
    if v_anchor is null then raise exception 'anchor "%" is not in tier %', v_anchor_id, p_tier using errcode = '22023'; end if;
    if v_at like 'before:%' then
      select max(x) into v_lo from unnest(v_pos) x where x < v_anchor;
      v_lo := coalesce(v_lo, v_anchor - 1024); v_hi := v_anchor;
    else
      select min(x) into v_hi from unnest(v_pos) x where x > v_anchor;
      v_hi := coalesce(v_hi, v_anchor + 1024); v_lo := v_anchor;
    end if;
    for i in 1..p_n loop v_out := v_out || round(v_lo + (v_hi - v_lo) * i / (p_n + 1), 6); end loop;
  else
    raise exception 'invalid position "%" (end | top | before:<ref> | after:<ref>)', p_at using errcode = '22023';
  end if;
  return v_out;
end $$;

create or replace function ops.tier_move(p_doc text, p_refs text[], p_tier text, p_at text default 'end', p_summary text default null) returns jsonb
language plpgsql set search_path = '' as $$
declare d public.collab_documents := ops.doc(p_doc); v_ids text[] := ops.tier_entries(d.id, p_refs);
  v_tier text := ops.tier_group(d.id, p_tier); v_pos numeric[]; v_changes jsonb := '[]'; v_title text; i int;
begin
  v_pos := ops.tier_slots(d.id, v_tier, cardinality(v_ids), p_at, v_ids);
  select payload->>'title' into v_title from public.collab_entities where document_id = d.id and id = v_tier;
  for i in 1..cardinality(v_ids) loop
    v_changes := v_changes || jsonb_build_array(jsonb_build_object('id', v_ids[i], 'payload',
      (select e.payload || jsonb_build_object('tierId', v_tier, 'position', v_pos[i])
       from public.collab_entities e where e.document_id = d.id and e.id = v_ids[i])));
  end loop;
  return ops.save(d.id, v_changes, coalesce(p_summary, 'CLI 이동 → ' || v_title || ' · ' || array_to_string(p_refs, ', ')));
end $$;

-- p_ref: appearance id, or character id for its default appearance.
create or replace function ops.tier_add(p_doc text, p_ref text, p_tier text, p_ctp text default null, p_note text default '',
  p_at text default 'end', p_source_name text default null, p_summary text default null) returns jsonb
language plpgsql set search_path = '' as $$
declare d public.collab_documents := ops.doc(p_doc); v_tier text := ops.tier_group(d.id, p_tier);
  a public.character_appearances; c public.characters; v_existing text; v_id text := 'entry-' || gen_random_uuid();
begin
  select * into a from public.character_appearances where id = p_ref;
  if a.id is null then
    select * into a from public.character_appearances where character_id = p_ref order by is_default desc, sort_order limit 1;
  end if;
  if a.id is null then raise exception 'unknown appearance or character "%"', p_ref using errcode = '22023'; end if;
  select * into c from public.characters where id = a.character_id;
  select e.payload->>'tierId' into v_existing from public.collab_entities e
  where e.document_id = d.id and not e.deleted and e.payload->>'type' = 'tier-entry' and e.payload->>'appearanceId' = a.id limit 1;
  if v_existing is not null then
    raise exception '% is already in % (%); use tier move', a.id, d.id, v_existing using errcode = '22023';
  end if;
  return ops.save(d.id, jsonb_build_array(jsonb_build_object('id', v_id, 'payload', jsonb_build_object(
    'type', 'tier-entry', 'characterId', a.character_id, 'appearanceId', a.id, 'tierId', v_tier,
    'combatType', coalesce(nullif(a.combat_type, 'Unknown'), nullif(c.combat_type, 'Unknown'), 'Universal'),
    'position', (ops.tier_slots(d.id, v_tier, 1, p_at))[1],
    'ctpId', coalesce(p_ctp, case when d.mode = 'pve' then 'rage' else 'authority' end),
    'note', coalesce(p_note, ''), 'sourceName', coalesce(p_source_name, c.name, a.character_id),
    'sourceImageUrl', coalesce(a.image_local_url, a.image_url, '')))),
    coalesce(p_summary, 'CLI 추가 · ' || a.id));
end $$;

create or replace function ops.tier_remove(p_doc text, p_refs text[], p_summary text default null) returns jsonb
language plpgsql set search_path = '' as $$
declare d public.collab_documents := ops.doc(p_doc); v_ids text[] := ops.tier_entries(d.id, p_refs);
begin
  return ops.save(d.id, (select jsonb_agg(jsonb_build_object('id', x, 'payload', null)) from unnest(v_ids) x),
    coalesce(p_summary, 'CLI 삭제 · ' || array_to_string(p_refs, ', ')));
end $$;

-- Null arguments keep the current value.
create or replace function ops.tier_set(p_doc text, p_ref text, p_ctp text default null, p_note text default null,
  p_combat text default null, p_summary text default null) returns jsonb
language plpgsql set search_path = '' as $$
declare d public.collab_documents := ops.doc(p_doc); v_id text := (ops.tier_entries(d.id, array[p_ref]))[1]; v jsonb;
begin
  if p_ctp is not null and p_ctp not in ('rage','competition','insight','liberation','ascent','conquest','greed','judgement',
      'energy','destruction','authority','regeneration','refinement','transcendence','patience','ultimate-obelisk') then
    raise exception 'unknown CTP "%"', p_ctp using errcode = '22023';
  end if;
  select payload into v from public.collab_entities where document_id = d.id and id = v_id;
  v := v || jsonb_strip_nulls(jsonb_build_object('ctpId', p_ctp, 'note', p_note, 'combatType', p_combat));
  return ops.save(d.id, jsonb_build_array(jsonb_build_object('id', v_id, 'payload', v)),
    coalesce(p_summary, 'CLI 수정 · ' || p_ref));
end $$;

-- Reads ---------------------------------------------------------------------------------------

create or replace function ops.tier_board(p_doc text, p_published boolean default false) returns jsonb
language plpgsql stable set search_path = '' as $$
declare d public.collab_documents := ops.doc(p_doc); v jsonb;
begin
  with src as (
    select x->>'id' as id, x->'payload' as p from public.collab_releases r, jsonb_array_elements(r.payload->'entities') x
    where p_published and r.id = d.published_release_id
    union all
    select e.id, e.payload from public.collab_entities e where not p_published and e.document_id = d.id and not e.deleted
  )
  select jsonb_build_object('doc', d.id, 'published', p_published, 'revision', d.draft_revision, 'groups', coalesce(jsonb_agg(jsonb_build_object(
      'id', g.id, 'title', g.p->>'title',
      'entries', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', s.id, 'c', s.p->>'characterId', 'a', s.p->>'appearanceId',
          'ctp', s.p->>'ctpId', 'note', nullif(s.p->>'note', ''))) order by (s.p->>'position')::numeric, s.id)
        from src s where s.p->>'type' = 'tier-entry' and s.p->>'tierId' = g.id), '[]'))
    order by (g.p->>'position')::numeric), '[]'))
  into v from src g where g.p->>'type' = 'tier-group';
  return v;
end $$;

create or replace function ops.diff(p_doc text) returns jsonb
language plpgsql stable set search_path = '' as $$
declare d public.collab_documents := ops.doc(p_doc); v jsonb;
begin
  with pub as (
    select x->>'id' as id, x->'payload' as p from public.collab_releases r, jsonb_array_elements(r.payload->'entities') x
    where r.id = d.published_release_id
  ), cur as (
    select e.id, e.payload as p from public.collab_entities e where e.document_id = d.id and not e.deleted
  ), changed as (
    select coalesce(c.id, b.id) as id, b.p as old_p, c.p as new_p
    from pub b full join cur c on c.id = b.id where b.p is distinct from c.p
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', id,
      'op', case when old_p is null then 'added' when new_p is null then 'removed' else 'changed' end,
      'label', coalesce(new_p, old_p)->>'appearanceId',
      'tier', coalesce(new_p, old_p)->>'tierId',
      'fields', case when old_p is not null and new_p is not null then (
        select jsonb_object_agg(k, jsonb_build_array(old_p->k, new_p->k))
        from (select jsonb_object_keys(old_p || new_p) as k) ks where old_p->k is distinct from new_p->k) end
    ) order by id), '[]')
  into v from changed;
  return jsonb_build_object('doc', d.id, 'revision', d.draft_revision,
    'release', (select version from public.collab_releases where id = d.published_release_id), 'changes', v);
end $$;

create or replace function ops.history(p_doc text, p_limit int default 10) returns jsonb
language plpgsql stable set search_path = '' as $$
declare d public.collab_documents := ops.doc(p_doc);
begin
  return jsonb_build_object('doc', d.id,
    'releases', coalesce((select jsonb_agg(x order by x->>'at' desc) from (
      select jsonb_build_object('version', r.version, 'id', r.id, 'summary', r.summary, 'at', r.created_at,
        'by', (select nickname from public.app_profiles where user_id = r.created_by),
        'live', r.id = d.published_release_id) as x
      from public.collab_releases r where r.document_id = d.id order by r.created_at desc limit p_limit) t), '[]'),
    'events', coalesce((select jsonb_agg(x order by x->>'at' desc) from (
      select jsonb_build_object('revision', e.revision, 'op', e.operation, 'summary', e.summary, 'at', e.created_at,
        'by', (select nickname from public.app_profiles where user_id = e.actor_id),
        'n', case when jsonb_typeof(e.changes) = 'array' then jsonb_array_length(e.changes) end) as x
      from public.collab_events e where e.document_id = d.id order by e.created_at desc limit p_limit) t), '[]'));
end $$;

create or replace function ops.requests(p_doc text default null) returns jsonb
language plpgsql stable set search_path = '' as $$
declare v_doc text := case when p_doc is null or p_doc = '' then null else (ops.doc(p_doc)).id end;
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'doc', p.document_id, 'at', p.created_at,
      'by', (select nickname from public.app_profiles where user_id = p.author_id), 'message', p.message,
      'changes', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', c->>'id', 'a', c->'payload'->>'appearanceId',
          'tier', c->'payload'->>'tierId', 'type', c->'payload'->>'type', 'delete', case when c->'payload' is null or c->'payload' = 'null'::jsonb then true end)))
        from jsonb_array_elements(p.changes) c)) order by p.created_at)
    from public.collab_proposals p where p.status = 'pending' and (v_doc is null or p.document_id = v_doc)), '[]');
end $$;

-- Tier requests are reviewed per entry like the app: accepting one rejects the other targets.
create or replace function ops.review(p_proposal uuid, p_accept boolean, p_message text default null) returns jsonb
language plpgsql set search_path = '' as $$
declare p public.collab_proposals; d public.collab_documents;
  v_message text := coalesce(nullif(trim(p_message), ''), case when p_accept then '반영' else '반려' end);
begin
  select * into p from public.collab_proposals where id = p_proposal;
  if p.id is null or p.status <> 'pending' then raise exception 'no pending proposal %', p_proposal using errcode = '22023'; end if;
  select * into d from public.collab_documents where id = p.document_id;
  if d.kind = 'tier' and jsonb_array_length(p.changes) = 1 and p.changes->0->'payload'->>'type' = 'tier-entry' then
    return ops.command(d.id, 'review_tier_request', jsonb_build_object(
      'status', case when p_accept then 'accepted' else 'rejected' end,
      'entityId', p.changes->0->>'id', 'tierId', p.changes->0->'payload'->>'tierId',
      'proposalIds', case when p_accept then (select jsonb_agg(x.id) from public.collab_proposals x
          where x.document_id = d.id and x.status = 'pending' and jsonb_array_length(x.changes) = 1
            and x.changes->0->>'id' = p.changes->0->>'id' and x.changes->0->'payload'->>'type' = 'tier-entry')
        else jsonb_build_array(p.id) end,
      'message', v_message, 'otherMessage', '다른 요청 반영', 'summary', 'CLI 요청 검토'));
  end if;
  return ops.command(d.id, 'review_proposal', jsonb_build_object('proposalId', p.id,
    'status', case when p_accept then 'accepted' else 'rejected' end, 'message', v_message, 'summary', 'CLI 요청 검토'));
end $$;

create or replace function ops.status() returns jsonb
language plpgsql stable set search_path = '' as $$
begin
  return jsonb_build_object(
    'db', pg_size_pretty(pg_database_size(current_database())),
    'users', (select count(*) from public.app_profiles),
    'active7d', (select count(*) from auth.users where last_sign_in_at > now() - interval '7 days'),
    'docs', (select jsonb_agg(jsonb_build_object('id', d.id, 'revision', d.draft_revision, 'release', r.version,
        'unpublished', d.draft_revision is distinct from r.draft_revision, 'visibility', d.visibility,
        'pending', (select count(*) from public.collab_proposals p where p.document_id = d.id and p.status = 'pending'))
      order by d.id) from public.collab_documents d left join public.collab_releases r on r.id = d.published_release_id),
    'personal', jsonb_build_object('rows', (select count(*) from public.user_content_settings),
      'size', pg_size_pretty(pg_total_relation_size('public.user_content_settings'))),
    'saveLog', jsonb_build_object('rows', (select count(*) from public.user_settings_requests),
      'size', pg_size_pretty(pg_total_relation_size('public.user_settings_requests'))),
    'board', jsonb_build_object('posts', (select count(*) from public.board_posts), 'comments', (select count(*) from public.board_comments)),
    'cron', (select jsonb_agg(jsonb_build_object('job', j.jobname, 'schedule', j.schedule, 'active', j.active,
        'last', (select jsonb_build_object('status', x.status, 'at', x.start_time) from cron.job_run_details x
          where x.jobid = j.jobid order by x.start_time desc limit 1))) from cron.job j));
end $$;

create or replace function ops.users() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('nickname', p.nickname, 'role', p.role, 'joined', p.created_at,
      'lastSignIn', u.last_sign_in_at,
      'personalKeys', (select count(*) from public.user_content_settings s where s.user_id = p.user_id),
      'posts', (select count(*) from public.board_posts b where b.user_id = p.user_id)) order by p.created_at), '[]')
  from public.app_profiles p left join auth.users u on u.id = p.user_id;
$$;

create or replace function ops.board(p_limit int default 20) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(x order by (x->>'pinned')::boolean desc, x->>'at' desc), '[]') from (
    select jsonb_build_object('id', b.id, 'category', b.category, 'title', b.title, 'by', b.author_nickname,
      'pinned', b.is_pinned, 'at', b.created_at,
      'comments', (select count(*) from public.board_comments c where c.post_id = b.id)) as x
    from public.board_posts b order by b.is_pinned desc, b.created_at desc limit p_limit) t;
$$;

create or replace function ops.board_pin(p_post uuid, p_pinned boolean) returns jsonb
language plpgsql set search_path = '' as $$
declare v_title text;
begin
  update public.board_posts set is_pinned = p_pinned, updated_at = now() where id = p_post returning title into v_title;
  if v_title is null then raise exception 'no post %', p_post using errcode = '22023'; end if;
  return jsonb_build_object('id', p_post, 'title', v_title, 'pinned', p_pinned);
end $$;

-- Permanent: the post and its comments are gone. The CLI asks for --confirm.
create or replace function ops.board_delete(p_post uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare v_title text; v_comments int;
begin
  delete from public.board_comments where post_id = p_post;
  get diagnostics v_comments = row_count;
  delete from public.board_posts where id = p_post returning title into v_title;
  if v_title is null then raise exception 'no post %', p_post using errcode = '22023'; end if;
  return jsonb_build_object('id', p_post, 'title', v_title, 'deletedComments', v_comments);
end $$;

-- Runs one ops call and rolls it back, reporting what it would have returned.
create or replace function ops.dry_run(p_sql text) returns jsonb
language plpgsql set search_path = '' as $$
declare r jsonb;
begin
  if p_sql !~* '^\s*select\s+ops\.[a-z_]+\(' then
    raise exception 'dry_run accepts one "select ops.<fn>(...)" call' using errcode = '22023';
  end if;
  execute p_sql into r;
  raise exception 'DRYRUN %', coalesce(r::text, 'null') using errcode = 'P0001';
end $$;

create or replace function ops.help() returns text
language sql stable set search_path = '' as $$
  select string_agg('ops.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', E'\n' order by p.proname)
  from pg_proc p where p.pronamespace = 'ops'::regnamespace;
$$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'ops'::regnamespace loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
