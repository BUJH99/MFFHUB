create or replace function collab_private.read_document_with_release(
  p_document_id text, p_mode text, p_known_release_id uuid
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  d public.collab_documents;
  r public.collab_releases;
  v_role text;
  entries jsonb;
begin
  select * into strict d from public.collab_documents where id = p_document_id;
  v_role := collab_private.role_for(d.id);
  if not collab_private.can_read(d.id) then raise exception 'document access denied' using errcode = '42501'; end if;
  if p_mode not in ('draft', 'published') then raise exception 'invalid read mode' using errcode = '22023'; end if;

  if p_mode = 'draft' then
    if auth.uid() is null or v_role = 'viewer' then raise exception 'draft access denied' using errcode = '42501'; end if;
    select coalesce(jsonb_agg(collab_private.entity_json(e) order by e.id), '[]')
      into entries from public.collab_entities e where document_id = d.id;
  else
    select * into r from public.collab_releases where id = d.published_release_id and document_id = d.id;
    if r.id is null or r.id is distinct from p_known_release_id then
      entries := coalesce(r.payload -> 'entities', '[]'::jsonb);
    end if;
  end if;

  return jsonb_build_object(
    'document', case when p_mode = 'published' and v_role = 'viewer' then
      collab_private.document_json(d) || jsonb_build_object('draftRevision', coalesce(r.draft_revision, 0), 'needsReview', false)
      else collab_private.document_json(d) end,
    'role', v_role,
    'entities', entries,
    'release', case when r.id is null then null else
      jsonb_build_object('id', r.id, 'version', r.version, 'summary', r.summary, 'createdAt', r.created_at) end
  );
end;
$$;
revoke all on function collab_private.read_document_with_release(text,text,uuid) from public, anon, authenticated;
grant execute on function collab_private.read_document_with_release(text,text,uuid) to anon, authenticated;

create or replace function collab_private.read_document(p_document_id text, p_mode text)
returns jsonb
language sql stable security invoker set search_path = '' as $$
  select collab_private.read_document_with_release(p_document_id, p_mode, null);
$$;

create or replace function public.collab_read_if_changed(p_document_id text, p_known_release_id uuid)
returns jsonb
language sql stable security invoker set search_path = '' as $$
  select collab_private.read_document_with_release(p_document_id, 'published', p_known_release_id);
$$;
revoke all on function public.collab_read_if_changed(text,uuid) from public, anon, authenticated;
grant execute on function public.collab_read_if_changed(text,uuid) to anon, authenticated;
