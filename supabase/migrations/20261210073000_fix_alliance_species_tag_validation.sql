-- Fix ABX/ABL publication validation when round conditions list species in requiredTags.
-- In public.character_appearances, species lives in the species column (e.g. 'Mutant', 'Human',
-- 'Alien', 'Inhuman'), not inside the tags array, while client/seed conditions emit lowercased
-- species names in requiredTags alongside restrictions.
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
         if lower(restriction) in ('human','alien','mutant','inhuman') then
           if lower(coalesce(a.species,'')) is distinct from lower(restriction) then
             raise exception 'battle species restriction: %',e.id using errcode='22023';
           end if;
         elsif not exists (
           select 1 from unnest(coalesce(a.tags,'{}'::text[])) as t(tag)
           where lower(regexp_replace(t.tag,'\s+','-','g')) = lower(regexp_replace(restriction,'\s+','-','g'))
         ) then
           raise exception 'battle tag restriction: %',e.id using errcode='22023';
         end if;
       end loop;
     end loop;
   end if;
 end loop;
 if d.kind='tier' and exists(select 1 from public.collab_entities where document_id=d.id and not deleted and payload->>'type'='tier-entry' group by payload->>'tierId',payload->>'characterId',payload->>'appearanceId' having count(*)>1) then raise exception 'duplicate tier appearance' using errcode='22023'; end if;
 if d.kind='tier' and exists(select 1 from public.collab_entities where document_id=d.id and not deleted and payload->>'type'='tier-group' group by trim(payload->>'title') having count(*)>1) then raise exception 'duplicate tier group title' using errcode='22023'; end if;
 if d.kind='tier' and exists(select 1 from public.collab_entities where document_id=d.id and not deleted group by payload->>'type',payload->>'tierId',payload->>'combatType',payload->'position' having count(*)>1) then raise exception 'duplicate tier position' using errcode='22023'; end if;
 if d.kind='alliance' and exists(select 1 from public.collab_entities where document_id=d.id and not deleted group by payload->>'type',payload->>'roundNo',payload->>'teamKind' having count(*)>1) then raise exception 'duplicate battle round / team' using errcode='22023'; end if;
end;
$$;
