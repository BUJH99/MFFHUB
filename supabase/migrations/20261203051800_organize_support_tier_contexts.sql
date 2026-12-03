-- Upgrade initialized Support drafts. New drafts still start from the bundled seed.
do $$
declare
  document public.collab_documents;
  had_pvp_meta boolean;
  changed_groups integer;
begin
  select * into document from public.collab_documents where id = 'tier-support' for update;
  if not found or document.draft_revision = 0 then return; end if;

  select exists (
    select 1 from public.collab_entities where document_id = document.id and id = 'tier-pvpmeta'
  ) into had_pvp_meta;

  insert into public.collab_entities(document_id, id, payload, version, deleted)
  select document.id, tier.id, jsonb_build_object('type', 'tier-group', 'title', tier.title, 'position', tier.position), 1, false
  from (values
    ('tier-supportmeta', 'PVE META', 1024),
    ('tier-pvpmeta', 'PVP META', 2048),
    ('tier-pvea', 'PVE A', 3072),
    ('tier-pvpa', 'PVP A', 4096),
    ('tier-pveb', 'PVE B', 5120),
    ('tier-pvpb', 'PVP B', 6144),
    ('tier-poor', 'Poor Tier', 7168)
  ) as tier(id, title, position)
  on conflict (document_id, id) do update
  set payload = excluded.payload, deleted = false, version = collab_entities.version + 1, updated_at = now()
  where collab_entities.payload is distinct from excluded.payload or collab_entities.deleted;
  get diagnostics changed_groups = row_count;

  if not had_pvp_meta then
    -- The four cards already listed in the explicit PvP support seed.
    insert into public.collab_entities(document_id, id, payload, version, deleted)
    select document.id, entry.id, jsonb_build_object(
      'type', 'tier-entry', 'characterId', entry.character_id, 'appearanceId', entry.appearance_id,
      'tierId', 'tier-pvpmeta', 'combatType', entry.combat_type, 'position', entry.position, 'ctpId', 'insight', 'note', ''
    ), 1, false
    from (values
      ('entry-wasp-hei7m2', 'wasp', 'wasp3', 'Blast', 1024),
      ('entry-colossus-1tzaga5', 'colossus', 'colossus3', 'Combat', 2048),
      ('entry-nickfury-1m4dfx6', 'nickfury', 'nickfury4', 'Speed', 3072),
      ('entry-valkyrie-2tq9jc', 'valkyrie', 'valkyrie2', 'Combat', 4096)
    ) as entry(id, character_id, appearance_id, combat_type, position)
    on conflict (document_id, id) do nothing;
  end if;

  if changed_groups > 0 then
    update public.collab_documents set draft_revision = draft_revision + 1, updated_at = now() where id = document.id;
  end if;
end;
$$;
