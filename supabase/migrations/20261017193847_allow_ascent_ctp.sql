-- Accept the official 12.3 Ascent (도약) CTP in published tier and alliance payloads.
-- Existing shape, appearance, role and duplicate checks remain unchanged.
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
   if p_publish and coalesce(p->>'ctpId','') not in ('rage','competition','insight','liberation','ascent','conquest','greed','judgement','energy','destruction','authority','regeneration','refinement','transcendence','patience','ultimate-obelisk') then raise exception 'unknown tier equipment' using errcode='22023'; end if;
 elsif p_kind='alliance' and t='battle-team' then
   if coalesce(p->>'roundNo','') !~ '^[0-9]+$' or (p->>'roundNo')::int not between 1 and 28
      or coalesce(p->>'teamKind','') not in ('tagPlay','soloDeal') or jsonb_typeof(p->'members') is distinct from 'array'
      or jsonb_array_length(p->'members')<>3 then raise exception 'invalid 3-person battle team' using errcode='22023'; end if;
   for m in select value from jsonb_array_elements(p->'members') loop
     if jsonb_typeof(m) is distinct from 'object' or coalesce(m->>'role','') not in ('dealer','buffer') then raise exception 'invalid member role' using errcode='22023'; end if;
     if p_publish and not exists(select 1 from public.character_appearances where id=m->>'appearanceId' and character_id=m->>'characterId') then
       raise exception 'unresolved battle appearance: %',m->>'appearanceId' using errcode='22023'; end if;
     if p_publish and coalesce(m->>'ctpId','') not in ('rage','competition','insight','liberation','ascent','conquest','greed','judgement','energy','destruction','authority','regeneration','refinement','transcendence','patience','ultimate-obelisk') then raise exception 'unknown battle equipment: %',m->>'ctpId' using errcode='22023'; end if;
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
