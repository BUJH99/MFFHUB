-- Preserve the 4-star passive source category emitted by the catalog feed.
alter table public.character_effects
  drop constraint character_effects_source_kind_check,
  add constraint character_effects_source_kind_check check (
    source_kind in ('Leadership','4★ Passive','Tier-2 Passive','Tier-3 Passive','Tier-4 Passive','Uniform Effect','Artifact Exclusive Skill','Other')
  );
