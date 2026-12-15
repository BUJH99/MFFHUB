-- ops (see 20261215100000): entity listing, ABX/ABL boards and slot edits, and the admin's own
-- personal data. Personal writes go through collab_private.save_user_settings as the admin, so the
-- version check, request log and the browser's reconcile-on-next-sync behave like an app save.

create or replace function ops.entities(p_doc text, p_type text default null) returns jsonb
language plpgsql stable set search_path = '' as $$
declare d public.collab_documents := ops.doc(p_doc);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'type', e.payload->>'type', 'label', case e.payload->>'type'
      when 'tier-group' then e.payload->>'title'
      when 'tier-entry' then (e.payload->>'appearanceId') || '@' || (e.payload->>'tierId')
      when 'battle-condition' then 'R' || (e.payload->>'roundNo') || ' ' || coalesce(e.payload->'condition'->>'label', '')
      when 'battle-team' then 'R' || (e.payload->>'roundNo') || ' ' || (e.payload->>'teamKind') || ' ' ||
        coalesce((select string_agg(m->>'characterId', ',') from jsonb_array_elements(e.payload->'members') m), '')
      else left(e.payload::text, 80) end) order by e.id)
    from public.collab_entities e where e.document_id = d.id and not e.deleted
      and (p_type is null or e.payload->>'type' = p_type)), '[]');
end $$;

create or replace function ops.alliance_board(p_doc text, p_round int default null, p_published boolean default false) returns jsonb
language plpgsql stable set search_path = '' as $$
declare d public.collab_documents := ops.doc(p_doc);
begin
  if d.kind <> 'alliance' then raise exception '% is not an ABX/ABL document', d.id using errcode = '22023'; end if;
  return (with src as (
      select x->>'id' as id, x->'payload' as p from public.collab_releases r, jsonb_array_elements(r.payload->'entities') x
      where p_published and r.id = d.published_release_id
      union all
      select e.id, e.payload from public.collab_entities e where not p_published and e.document_id = d.id and not e.deleted
    ), rounds as (
      select distinct (p->>'roundNo')::int as round from src where p ? 'roundNo' and (p_round is null or (p->>'roundNo')::int = p_round)
    )
    select jsonb_build_object('doc', d.id, 'published', p_published, 'revision', d.draft_revision,
      'rounds', coalesce(jsonb_agg(jsonb_build_object('round', r.round,
        'condition', (select s.p->'condition' from src s where s.p->>'type' = 'battle-condition' and (s.p->>'roundNo')::int = r.round limit 1),
        'teams', (select jsonb_object_agg(s.p->>'teamKind', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
              'c', m->>'characterId', 'a', m->>'appearanceId', 'role', m->>'role', 'ctp', m->>'ctpId', 'grade', m->>'ctpGrade')))
            from jsonb_array_elements(s.p->'members') m))
          from src s where s.p->>'type' = 'battle-team' and (s.p->>'roundNo')::int = r.round)) order by r.round), '[]'))
    from rounds r);
end $$;

-- Replace one slot (1-3) of a round's team. Null role/ctp/grade keep the slot's current values.
create or replace function ops.alliance_member(p_doc text, p_round int, p_kind text, p_slot int, p_ref text,
  p_ctp text default null, p_grade text default null, p_role text default null, p_summary text default null) returns jsonb
language plpgsql set search_path = '' as $$
declare d public.collab_documents := ops.doc(p_doc);
  v_kind text := case lower(coalesce(p_kind, '')) when 'solo' then 'soloDeal' when 'solodeal' then 'soloDeal'
    when 'tag' then 'tagPlay' when 'tagplay' then 'tagPlay' else p_kind end;
  v_id text := 'team-' || p_round || '-' || v_kind; v jsonb; v_old jsonb; a public.character_appearances;
begin
  if d.kind <> 'alliance' then raise exception '% is not an ABX/ABL document', d.id using errcode = '22023'; end if;
  if p_slot not between 1 and 3 then raise exception 'slot must be 1-3' using errcode = '22023'; end if;
  if p_grade is not null and p_grade not in ('normal', 'mighty', 'brilliant') then
    raise exception 'grade must be normal | mighty | brilliant' using errcode = '22023';
  end if;
  select payload into v from public.collab_entities where document_id = d.id and id = v_id and not deleted;
  if v is null then raise exception 'no team % in %', v_id, d.id using errcode = '22023'; end if;
  select * into a from public.character_appearances where id = p_ref;
  if a.id is null then
    select * into a from public.character_appearances where character_id = p_ref order by is_default desc, sort_order limit 1;
  end if;
  if a.id is null then raise exception 'unknown appearance or character "%"', p_ref using errcode = '22023'; end if;
  v_old := v->'members'->(p_slot - 1);
  v := jsonb_set(v, array['members', (p_slot - 1)::text], jsonb_build_object(
    'role', coalesce(p_role, v_old->>'role', 'dealer'),
    'ctpId', coalesce(p_ctp, v_old->>'ctpId', 'none'),
    'ctpGrade', coalesce(p_grade, v_old->>'ctpGrade', 'normal'),
    'characterId', a.character_id, 'appearanceId', a.id));
  return ops.save(d.id, jsonb_build_array(jsonb_build_object('id', v_id, 'payload', v)),
    coalesce(p_summary, 'CLI ' || upper(d.mode) || ' R' || p_round || ' ' || v_kind || ' ' || p_slot || '번 → ' || a.id));
end $$;

-- Personal data of the single admin ------------------------------------------------------------

create or replace function ops.me() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('key', s.content_key, 'version', s.version,
      'bytes', length(s.settings->>'raw'), 'updatedAt', s.updated_at) order by s.content_key), '[]')
  from public.user_content_settings s join public.app_profiles p on p.user_id = s.user_id where p.role = 'admin';
$$;

-- value: the stored JSON (parsed); raw: the exact stored string, for order-preserving edits.
create or replace function ops.me_get(p_key text) returns jsonb
language plpgsql stable set search_path = '' as $$
declare s public.user_content_settings; v_value jsonb;
begin
  select x.* into s from public.user_content_settings x join public.app_profiles p on p.user_id = x.user_id
  where p.role = 'admin' and x.content_key = p_key;
  if s.user_id is null then raise exception 'no personal data "%"', p_key using errcode = '22023'; end if;
  begin v_value := (s.settings->>'raw')::jsonb; exception when others then v_value := null; end;
  return jsonb_build_object('key', p_key, 'version', s.version, 'updatedAt', s.updated_at,
    'storageKey', s.settings->>'storageKey', 'value', v_value, 'raw', s.settings->'raw');
end $$;

-- p_raw is stored verbatim (null deletes the value). p_expected guards read-modify-write edits.
create or replace function ops.me_set(p_key text, p_raw text, p_expected bigint default null) returns jsonb
language plpgsql set search_path = '' as $$
declare s public.user_content_settings; v_admin uuid := ops.act_as_admin(); r jsonb;
begin
  select * into s from public.user_content_settings where user_id = v_admin and content_key = p_key;
  if s.user_id is null then raise exception 'no personal data "%" yet; save it once in the app first', p_key using errcode = '22023'; end if;
  if p_raw is not null then perform p_raw::jsonb; end if;
  r := collab_private.save_user_settings(p_key, jsonb_strip_nulls(jsonb_build_object(
      'storageKey', s.settings->>'storageKey', 'raw', p_raw, 'version', 2)) || case when p_raw is null then '{"raw": null, "deleted": true}'::jsonb else '{}'::jsonb end,
    coalesce(p_expected, s.version), gen_random_uuid());
  if r->>'status' = 'conflict' then
    raise exception 'personal data "%" changed meanwhile (now v%), retry', p_key, r->>'version' using errcode = '40001';
  end if;
  return r - 'settings';
end $$;

-- Server-side edit for the SQL path. jsonb re-sorts object keys; the CLI with DATABASE_URL
-- edits the raw string instead and keeps the original order.
create or replace function ops.me_patch(p_key text, p_path text[], p_value jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare v jsonb := ops.me_get(p_key);
begin
  if v->'value' is null or v->'value' = 'null'::jsonb then raise exception 'personal data "%" is not JSON', p_key using errcode = '22023'; end if;
  return ops.me_set(p_key, (case when p_value is null then (v->'value') #- p_path else jsonb_set(v->'value', p_path, p_value, true) end)::text,
    (v->>'version')::bigint);
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'ops'::regnamespace loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
