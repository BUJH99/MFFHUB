-- Release history and the caller's own proposals for anyone who can read the document.
-- collab_manage stays editor-only; this powers 업데이트 내역 and 내 요청.
create or replace function collab_private.document_history(p_document_id text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
 if not collab_private.can_read(p_document_id) then raise exception 'document access denied' using errcode='42501'; end if;
 return jsonb_build_object(
  'releases',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'version',r.version,'summary',r.summary,'createdAt',r.created_at,'payload',r.payload) order by r.version desc)
    from (select * from public.collab_releases where document_id=p_document_id order by version desc limit 12) r),'[]'),
  'proposals',case when auth.uid() is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'message',p.message,'changes',p.changes,'status',p.status,'reviewMessage',p.review_message,'createdAt',p.created_at,'reviewedAt',p.reviewed_at) order by p.created_at desc)
    from (select * from public.collab_proposals where document_id=p_document_id and author_id=auth.uid() order by created_at desc limit 20) p),'[]') end
 );
end;
$$;
create or replace function public.collab_history(p_document_id text) returns jsonb
language sql stable security invoker set search_path = '' as $$ select collab_private.document_history(p_document_id); $$;
revoke all on function collab_private.document_history(text),public.collab_history(text) from public;
grant execute on function collab_private.document_history(text),public.collab_history(text) to anon,authenticated;
