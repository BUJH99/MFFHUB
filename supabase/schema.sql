-- MFF DATA HUB / Supabase schema
-- 관리 편한 구조: 원천 수집(raw_source_snapshots) + 정규화 테이블 + 관리용 matrix view.

create extension if not exists pgcrypto;

create table if not exists public.app_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  login_id text not null unique,
  nickname text not null,
  role text not null default 'user' check (role in ('user','admin')),
  avatar_url text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists app_profiles_login_id_idx on public.app_profiles(login_id);
create index if not exists app_profiles_role_idx on public.app_profiles(role);

create or replace function public.current_user_role()
returns text
language sql
security definer
set search_path = public
as $$
  select role from public.app_profiles where user_id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() = 'admin', false);
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  metadata_login_id text;
  metadata_nickname text;
begin
  metadata_login_id := lower(nullif(trim(new.raw_user_meta_data ->> 'login_id'), ''));
  metadata_nickname := nullif(trim(new.raw_user_meta_data ->> 'nickname'), '');

  insert into public.app_profiles(user_id, login_id, nickname, role)
  values (
    new.id,
    coalesce(metadata_login_id, lower(split_part(new.email, '@', 1))),
    coalesce(metadata_nickname, coalesce(metadata_login_id, 'Agent')),
    'user'
  )
  on conflict (user_id) do update
    set login_id = excluded.login_id,
        nickname = excluded.nickname,
        updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

create table if not exists public.characters (
  id text primary key,
  name text not null unique,
  portrait_url text,
  portrait_local_url text,
  combat_type text check (combat_type in ('Combat','Blast','Speed','Universal','Unknown')) default 'Unknown',
  side text check (side in ('Hero','Villain','Neutral','Unknown')) default 'Unknown',
  gender text,
  species text,
  tags text[] default '{}',
  source text default 'manual',
  source_url text,
  updated_at timestamptz default now()
);

-- Stable portrait/form records. Keep the legacy uniforms table below for
-- existing account references while new skill data targets an appearance id.
create table if not exists public.character_appearances (
  id text primary key,
  character_id text not null references public.characters(id) on delete cascade,
  name text not null,
  is_default boolean not null default false,
  sort_order int not null default 0,
  image_url text,
  image_local_url text,
  combat_type text check (combat_type in ('Combat','Blast','Speed','Universal','Unknown')) default 'Unknown',
  side text check (side in ('Hero','Villain','Neutral','Unknown')) default 'Unknown',
  gender text,
  species text,
  tags text[] not null default '{}',
  source_url text,
  updated_at timestamptz not null default now(),
  constraint character_appearances_character_name_uniq unique(character_id, name),
  constraint character_appearances_sort_order_check check (sort_order >= 0)
);

create unique index if not exists character_appearances_default_uniq
  on public.character_appearances(character_id)
  where is_default = true;
create index if not exists character_appearances_character_idx
  on public.character_appearances(character_id);

create table if not exists public.appearance_abilities (
  id text primary key,
  appearance_id text not null references public.character_appearances(id) on delete cascade,
  kind text not null,
  source_skill_type text not null,
  source_skill_id bigint,
  name text not null,
  cooldown numeric,
  target text,
  activation text,
  icon text,
  sort_order int not null default 0,
  source_url text,
  raw_data jsonb not null default '{}'::jsonb,
  constraint appearance_abilities_kind_check
    check (kind in ('leader','passive','uniform_effect')),
  constraint appearance_abilities_cooldown_check
    check (cooldown is null or cooldown >= 0),
  constraint appearance_abilities_sort_order_check check (sort_order >= 0),
  constraint appearance_abilities_appearance_source_type_uniq
    unique(appearance_id, source_skill_type)
);

create index if not exists appearance_abilities_appearance_kind_order_idx
  on public.appearance_abilities(appearance_id, kind, sort_order);

create table if not exists public.appearance_ability_effects (
  id text primary key,
  appearance_ability_id text not null references public.appearance_abilities(id) on delete cascade,
  stage_id bigint,
  stage_order int not null,
  effect_order int not null,
  source_effect_id bigint,
  ability_code int,
  effect_name text,
  description text not null,
  duration numeric,
  tick numeric,
  persistent boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  constraint appearance_ability_effects_stage_order_check check (stage_order > 0),
  constraint appearance_ability_effects_effect_order_check check (effect_order > 0),
  constraint appearance_ability_effects_duration_check check (duration is null or duration >= 0),
  constraint appearance_ability_effects_tick_check check (tick is null or tick >= 0),
  constraint appearance_ability_effects_ability_order_uniq
    unique(appearance_ability_id, stage_order, effect_order)
);

create index if not exists appearance_ability_effects_ability_idx
  on public.appearance_ability_effects(appearance_ability_id);

create table if not exists public.appearance_ability_coverage (
  appearance_id text not null references public.character_appearances(id) on delete cascade,
  kind text not null,
  status text not null default 'missing',
  source_url text,
  note text,
  reviewed_at timestamptz,
  primary key(appearance_id, kind),
  constraint appearance_ability_coverage_kind_check
    check (kind in ('leader','passive','uniform_effect')),
  constraint appearance_ability_coverage_status_check
    check (status in ('complete','not_applicable','missing','needs_review'))
);

create index if not exists appearance_ability_coverage_status_idx
  on public.appearance_ability_coverage(status, kind);

create table if not exists public.uniforms (
  id uuid primary key default gen_random_uuid(),
  character_id text references public.characters(id) on delete cascade,
  name text not null,
  acquisition text,
  season text,
  cost text,
  release_update text,
  release_date text,
  image_url text,
  image_local_url text,
  source_url text default 'https://thanosvibs.money/uniforms',
  unique(character_id, name)
);

create table if not exists public.artifacts (
  id uuid primary key default gen_random_uuid(),
  character_id text references public.characters(id) on delete cascade,
  name text not null,
  exclusive_skill text,
  pve_score text,
  pvp_score text,
  effects jsonb default '[]'::jsonb,
  acquisition text,
  release_update text,
  image_url text,
  image_local_url text,
  source_url text default 'https://thanosvibs.money/artifacts',
  unique(character_id)
);

create table if not exists public.comic_cards (
  id text primary key,
  name text not null unique,
  card_type text default 'Unknown',
  fixed_stats text[] default '{}',
  option_stats jsonb default '{}'::jsonb,
  image_url text,
  image_local_url text,
  source_url text default 'https://thanosvibs.money/cards',
  note text,
  updated_at timestamptz default now()
);

create table if not exists public.user_comic_cards (
  user_id uuid not null references public.app_profiles(user_id) on delete cascade,
  slot int not null check (slot between 1 and 5),
  card_id text references public.comic_cards(id) on delete set null,
  quality int,
  crafted_stars int,
  blue_stars int,
  pierce numeric,
  attack_contribution numeric,
  selected_options text[] default '{}',
  stats jsonb default '{}'::jsonb,
  priority text,
  memo text,
  updated_at timestamptz default now(),
  primary key(user_id, slot)
);

create table if not exists public.x_sword_elements (
  id text primary key,
  name text not null,
  korean_name text,
  color_name text,
  stat_key text not null,
  stat_label text not null,
  level_values jsonb default '[]'::jsonb,
  image_url text,
  image_local_url text,
  source_url text default 'https://thanosvibs.money/dailybuggle/script_guide_swords'
);

create table if not exists public.user_x_swords (
  user_id uuid not null references public.app_profiles(user_id) on delete cascade,
  slot int not null check (slot between 1 and 6),
  element_id text references public.x_sword_elements(id) on delete set null,
  level int default 0,
  runes text[] default '{}',
  option_stats jsonb default '{}'::jsonb,
  quality text,
  memo text,
  updated_at timestamptz default now(),
  primary key(user_id, slot)
);

create table if not exists public.team_up_collections (
  id text primary key,
  name text not null unique,
  target_hero_ids text[] default '{}',
  target_heroes text[] default '{}',
  icon_image_url text,
  source_url text default 'https://future-fight.fandom.com/wiki/Team-Up_Collection',
  recommended_options text[] default '{}',
  updated_at timestamptz default now()
);

create table if not exists public.user_team_up_collections (
  user_id uuid not null references public.app_profiles(user_id) on delete cascade,
  theme_id text not null references public.team_up_collections(id) on delete cascade,
  completed_steps int default 0,
  collection_level int default 0,
  option_level int default 0,
  selected_options text[] default '{}',
  applied_option text,
  stats jsonb default '{}'::jsonb,
  token_progress int default 0,
  token_goal int default 0,
  status text default 'farm',
  updated_at timestamptz default now(),
  primary key(user_id, theme_id)
);

alter table public.user_team_up_collections
  add column if not exists selected_options text[] default '{}';

create table if not exists public.alliance_battle_rotations (
  id text primary key,
  name text not null,
  version text,
  starts_at date,
  reset_timezone text default 'Asia/Seoul',
  source_url text default 'https://thanosvibs.money/abxl',
  community_url text,
  note text,
  updated_at timestamptz default now()
);

create table if not exists public.alliance_battle_conditions (
  id text primary key,
  rotation_id text references public.alliance_battle_rotations(id) on delete cascade,
  round_no int not null check (round_no between 1 and 28),
  mode text check (mode in ('Normal','Extreme','Legend','Infinite Challenge')) not null,
  content text check (content in ('AB','ABX','ABL','Infinity Challenge')) not null,
  is_reset_day boolean default false,
  restrictions text[] default '{}',
  required_type text,
  required_alignment text,
  required_gender text,
  required_tags text[] default '{}',
  cancel_effects text[] default '{}',
  source_url text default 'https://thanosvibs.money/abxl',
  note text,
  updated_at timestamptz default now(),
  unique(rotation_id, round_no, mode)
);

create table if not exists public.character_effects (
  id uuid primary key default gen_random_uuid(),
  character_id text references public.characters(id) on delete cascade,
  portrait_id text references public.character_appearances(id) on delete cascade,
  uniform_id uuid references public.uniforms(id) on delete cascade,
  uniform text,
  source_kind text default 'Other',
  effect_name text not null,
  magnitude numeric,
  magnitude_text text,
  restriction_text text,
  raw_text text,
  source_url text default 'https://thanosvibs.money/supports',
  constraint character_effects_source_kind_check check (
    source_kind in ('Leadership','4★ Passive','Tier-2 Passive','Tier-3 Passive','Tier-4 Passive','Uniform Effect','Artifact Exclusive Skill','Other')
  )
);

alter table public.character_effects
  add column if not exists portrait_id text references public.character_appearances(id) on delete cascade,
  add column if not exists uniform text;

create index if not exists character_effects_portrait_idx
  on public.character_effects(portrait_id);

create table if not exists public.user_characters (
  user_id uuid not null references public.app_profiles(user_id) on delete cascade,
  character_id text references public.characters(id) on delete cascade,
  owned boolean default false,
  tier text,
  level int,
  uniform_id uuid references public.uniforms(id) on delete set null,
  uniform_rank text,
  artifact_id uuid references public.artifacts(id) on delete set null,
  artifact_stars int,
  ctp text,
  memo text,
  updated_at timestamptz default now(),
  primary key(user_id, character_id)
);

create table if not exists public.user_character_preferences (
  user_id uuid not null references public.app_profiles(user_id) on delete cascade,
  character_id text references public.characters(id) on delete cascade,
  favorite boolean default false,
  priority text,
  build_role text,
  tags text[] default '{}',
  notes jsonb default '{}'::jsonb,
  updated_at timestamptz default now(),
  primary key(user_id, character_id)
);

create index if not exists user_character_preferences_user_idx on public.user_character_preferences(user_id);

create table if not exists public.user_world_boss_progress (
  user_id uuid not null references public.app_profiles(user_id) on delete cascade,
  boss_id text not null,
  unlocked boolean default false,
  highest_stage int default 0,
  conquer_level int default 0,
  daily_clear_count int default 0,
  stage_picks jsonb default '[]'::jsonb,
  memo text,
  updated_at timestamptz default now(),
  primary key(user_id, boss_id)
);

create index if not exists user_world_boss_progress_user_idx on public.user_world_boss_progress(user_id);

create table if not exists public.user_pvp_loadouts (
  user_id uuid not null references public.app_profiles(user_id) on delete cascade,
  mode text not null,
  slot int not null default 1,
  name text,
  is_primary boolean default false,
  deck jsonb default '{}'::jsonb,
  restrictions jsonb default '{}'::jsonb,
  memo text,
  updated_at timestamptz default now(),
  primary key(user_id, mode, slot)
);

create index if not exists user_pvp_loadouts_user_idx on public.user_pvp_loadouts(user_id);

create table if not exists public.user_content_settings (
  user_id uuid not null references public.app_profiles(user_id) on delete cascade,
  content_key text not null,
  settings jsonb default '{}'::jsonb,
  updated_at timestamptz default now(),
  primary key(user_id, content_key)
);

create index if not exists user_content_settings_user_idx on public.user_content_settings(user_id);

create table if not exists public.user_analytics_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_profiles(user_id) on delete cascade,
  snapshot_key text not null,
  source_content text,
  metrics jsonb default '{}'::jsonb,
  roster_summary jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);

create index if not exists user_analytics_snapshots_user_idx on public.user_analytics_snapshots(user_id);
create index if not exists user_analytics_snapshots_key_idx on public.user_analytics_snapshots(snapshot_key);

create table if not exists public.user_score_entries (
  user_id uuid not null references public.app_profiles(user_id) on delete cascade,
  player_nickname text,
  score_date date not null,
  content text not null check (content in ('ABX','ABL','Infinity Challenge')),
  score numeric default 0,
  team jsonb default '[]'::jsonb,
  memo text,
  is_public boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  primary key(user_id, score_date, content)
);

create index if not exists user_score_entries_user_idx on public.user_score_entries(user_id);
create index if not exists user_score_entries_date_idx on public.user_score_entries(score_date);

create table if not exists public.board_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_profiles(user_id) on delete cascade,
  author_nickname text,
  category text not null default 'general',
  title text not null,
  body text not null,
  is_pinned boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists board_posts_category_idx on public.board_posts(category);
create index if not exists board_posts_created_idx on public.board_posts(created_at);
create index if not exists board_posts_user_idx on public.board_posts(user_id);

create table if not exists public.board_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.board_posts(id) on delete cascade,
  user_id uuid not null references public.app_profiles(user_id) on delete cascade,
  author_nickname text,
  body text not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists board_comments_post_idx on public.board_comments(post_id);
create index if not exists board_comments_user_idx on public.board_comments(user_id);

create table if not exists public.raw_source_snapshots (
  id uuid primary key default gen_random_uuid(),
  source_name text not null,
  source_url text not null,
  fetched_at timestamptz default now(),
  content_hash text,
  payload jsonb not null
);

create or replace view public.v_uniform_skill_matrix
with (security_invoker = true)
as
with ability_payloads as (
  select
    aa.appearance_id,
    aa.kind,
    jsonb_agg(
      jsonb_build_object(
        'id', aa.id,
        'source_skill_type', aa.source_skill_type,
        'source_skill_id', aa.source_skill_id,
        'name', aa.name,
        'cooldown', aa.cooldown,
        'target', aa.target,
        'activation', aa.activation,
        'icon', aa.icon,
        'sort_order', aa.sort_order,
        'source_url', aa.source_url,
        'effects', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'id', aae.id,
              'stage_id', aae.stage_id,
              'stage_order', aae.stage_order,
              'effect_order', aae.effect_order,
              'source_effect_id', aae.source_effect_id,
              'ability_code', aae.ability_code,
              'effect_name', aae.effect_name,
              'description', aae.description,
              'duration', aae.duration,
              'tick', aae.tick,
              'persistent', aae.persistent,
              'metadata', aae.metadata
            ) order by aae.stage_order, aae.effect_order, aae.id
          )
          from public.appearance_ability_effects aae
          where aae.appearance_ability_id = aa.id
        ), '[]'::jsonb)
      ) order by aa.sort_order, aa.id
    ) as abilities
  from public.appearance_abilities aa
  group by aa.appearance_id, aa.kind
), coverage_payloads as (
  select
    aac.appearance_id,
    jsonb_object_agg(
      aac.kind,
      jsonb_build_object(
        'status', aac.status,
        'source_url', aac.source_url,
        'note', aac.note,
        'reviewed_at', aac.reviewed_at
      ) order by aac.kind
    ) as coverage
  from public.appearance_ability_coverage aac
  group by aac.appearance_id
)
select
  ca.id as appearance_id,
  ca.character_id,
  c.name as character_name,
  ca.name as appearance_name,
  ca.is_default,
  ca.sort_order,
  ca.image_url,
  ca.image_local_url,
  ca.combat_type,
  ca.side,
  ca.gender,
  ca.species,
  ca.tags,
  ca.source_url,
  ca.updated_at,
  coalesce((
    select ap.abilities
    from ability_payloads ap
    where ap.appearance_id = ca.id and ap.kind = 'leader'
  ), '[]'::jsonb) as leader,
  coalesce((
    select ap.abilities
    from ability_payloads ap
    where ap.appearance_id = ca.id and ap.kind = 'passive'
  ), '[]'::jsonb) as passive,
  coalesce((
    select ap.abilities
    from ability_payloads ap
    where ap.appearance_id = ca.id and ap.kind = 'uniform_effect'
  ), '[]'::jsonb) as uniform_effect,
  coalesce(cp.coverage, '{}'::jsonb) as coverage
from public.character_appearances ca
join public.characters c on c.id = ca.character_id
left join coverage_payloads cp on cp.appearance_id = ca.id;

create or replace view public.v_character_db_matrix
with (security_invoker = true)
as
select
  c.id as character_id,
  c.name as character_name,
  c.portrait_url,
  c.portrait_local_url,
  c.combat_type,
  c.side,
  coalesce(jsonb_agg(distinct jsonb_build_object(
    'uniform_id', u.id,
    'uniform', u.name,
    'acquisition', u.acquisition,
    'release_update', u.release_update,
    'release_date', u.release_date,
    'image_url', u.image_url,
    'image_local_url', u.image_local_url
  )) filter (where u.id is not null), '[]'::jsonb) as uniforms,
  jsonb_build_object(
    'artifact_id', a.id,
    'artifact', a.name,
    'exclusive_skill', a.exclusive_skill,
    'effects', a.effects,
    'pve_score', a.pve_score,
    'pvp_score', a.pvp_score,
    'image_url', a.image_url,
    'image_local_url', a.image_local_url
  ) as artifact,
  coalesce(jsonb_agg(distinct jsonb_build_object(
    'source_kind', e.source_kind,
    'effect_name', e.effect_name,
    'magnitude_text', e.magnitude_text,
    'restriction_text', e.restriction_text,
    'raw_text', e.raw_text,
    'uniform_id', e.uniform_id
  )) filter (where e.id is not null), '[]'::jsonb) as leader_passive_uniform_effects
from public.characters c
left join public.uniforms u on u.character_id = c.id
left join public.artifacts a on a.character_id = c.id
left join public.character_effects e on e.character_id = c.id
group by c.id, a.id;

create or replace view public.v_account_spec_matrix
with (security_invoker = true)
as
with users as (
  select user_id from public.user_comic_cards
  union
  select user_id from public.user_x_swords
  union
  select user_id from public.user_team_up_collections
)
select
  users.user_id,
  coalesce((
    select jsonb_agg(jsonb_build_object(
      'slot', ucc.slot,
      'card_id', cc.id,
      'card', cc.name,
      'card_type', cc.card_type,
      'quality', ucc.quality,
      'crafted_stars', ucc.crafted_stars,
      'blue_stars', ucc.blue_stars,
      'pierce', ucc.pierce,
      'attack_contribution', ucc.attack_contribution,
      'selected_options', ucc.selected_options,
      'stats', ucc.stats,
      'image_url', cc.image_url,
      'image_local_url', cc.image_local_url
    ) order by ucc.slot)
    from public.user_comic_cards ucc
    left join public.comic_cards cc on cc.id = ucc.card_id
    where ucc.user_id = users.user_id
  ), '[]'::jsonb) as comic_cards,
  coalesce((
    select jsonb_agg(jsonb_build_object(
      'slot', uxs.slot,
      'element_id', xse.id,
      'element', xse.name,
      'level', uxs.level,
      'runes', uxs.runes,
      'option_stats', uxs.option_stats,
      'quality', uxs.quality,
      'image_url', xse.image_url,
      'image_local_url', xse.image_local_url
    ) order by uxs.slot)
    from public.user_x_swords uxs
    left join public.x_sword_elements xse on xse.id = uxs.element_id
    where uxs.user_id = users.user_id
  ), '[]'::jsonb) as x_swords,
  coalesce((
    select jsonb_agg(jsonb_build_object(
      'theme_id', tuc.id,
      'theme', tuc.name,
      'completed_steps', utuc.completed_steps,
      'collection_level', utuc.collection_level,
      'option_level', utuc.option_level,
      'selected_options', utuc.selected_options,
      'applied_option', utuc.applied_option,
      'stats', utuc.stats,
      'token_progress', utuc.token_progress,
      'token_goal', utuc.token_goal,
      'status', utuc.status,
      'target_heroes', tuc.target_heroes
    ) order by tuc.name)
    from public.user_team_up_collections utuc
    left join public.team_up_collections tuc on tuc.id = utuc.theme_id
    where utuc.user_id = users.user_id
  ), '[]'::jsonb) as team_up_collections
from users;

create or replace view public.v_alliance_battle_monthly_conditions
with (security_invoker = true)
as
select
  r.id as rotation_id,
  r.name as rotation_name,
  r.version,
  r.starts_at,
  r.reset_timezone,
  c.round_no,
  c.mode,
  c.content,
  c.is_reset_day,
  c.restrictions,
  c.required_type,
  c.required_alignment,
  c.required_gender,
  c.required_tags,
  c.cancel_effects,
  c.source_url,
  c.note
from public.alliance_battle_rotations r
join public.alliance_battle_conditions c on c.rotation_id = r.id
order by r.starts_at desc nulls last, c.round_no, c.mode;

alter table public.app_profiles enable row level security;
alter table public.characters enable row level security;
alter table public.character_appearances enable row level security;
alter table public.appearance_abilities enable row level security;
alter table public.appearance_ability_effects enable row level security;
alter table public.appearance_ability_coverage enable row level security;
alter table public.uniforms enable row level security;
alter table public.artifacts enable row level security;
alter table public.comic_cards enable row level security;
alter table public.user_comic_cards enable row level security;
alter table public.x_sword_elements enable row level security;
alter table public.user_x_swords enable row level security;
alter table public.team_up_collections enable row level security;
alter table public.user_team_up_collections enable row level security;
alter table public.alliance_battle_rotations enable row level security;
alter table public.alliance_battle_conditions enable row level security;
alter table public.character_effects enable row level security;
alter table public.user_characters enable row level security;
alter table public.user_character_preferences enable row level security;
alter table public.user_world_boss_progress enable row level security;
alter table public.user_pvp_loadouts enable row level security;
alter table public.user_content_settings enable row level security;
alter table public.user_analytics_snapshots enable row level security;
alter table public.user_score_entries enable row level security;
alter table public.board_posts enable row level security;
alter table public.board_comments enable row level security;
alter table public.raw_source_snapshots enable row level security;


-- Optional app tables for dashboard/optimizer/history.
create table if not exists public.daily_challenges (
  id text primary key,
  challenge_date date not null,
  content text check (content in ('ABX','ABL')) not null,
  label text,
  rotation_round int,
  mode text,
  is_reset_day boolean default false,
  recommended_type text,
  required_alignment text,
  required_gender text,
  required_tags text[] default '{}',
  bonus_tags text[] default '{}',
  banned_tags text[] default '{}',
  cancel_effects text[] default '{}',
  source_url text,
  note text,
  updated_at timestamptz default now()
);

create table if not exists public.usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_profiles(user_id) on delete cascade,
  used_at date not null,
  content text not null,
  boss_or_mode text,
  dealer_id text references public.characters(id) on delete set null,
  leader_id text references public.characters(id) on delete set null,
  support_1_id text references public.characters(id) on delete set null,
  support_2_id text references public.characters(id) on delete set null,
  score numeric,
  memo text,
  created_at timestamptz default now()
);

create table if not exists public.calculator_presets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_profiles(user_id) on delete cascade,
  name text not null,
  preset jsonb not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.daily_challenges enable row level security;
alter table public.usage_logs enable row level security;
alter table public.calculator_presets enable row level security;

-- Re-runnable RLS policy setup. Supabase SQL Editor에서 여러 번 실행해도 안 터지게 drop/create 사용.
drop policy if exists "own profile insert" on public.app_profiles;
drop policy if exists "admin manage profiles" on public.app_profiles;
drop policy if exists "own or admin read profiles" on public.app_profiles;
drop policy if exists "own or admin update profiles" on public.app_profiles;
drop policy if exists "public read characters" on public.characters;
drop policy if exists "admin write characters" on public.characters;
drop policy if exists "public read character appearances" on public.character_appearances;
drop policy if exists "public read appearance abilities" on public.appearance_abilities;
drop policy if exists "public read appearance ability effects" on public.appearance_ability_effects;
drop policy if exists "public read appearance ability coverage" on public.appearance_ability_coverage;
drop policy if exists "public read uniforms" on public.uniforms;
drop policy if exists "admin write uniforms" on public.uniforms;
drop policy if exists "public read artifacts" on public.artifacts;
drop policy if exists "admin write artifacts" on public.artifacts;
drop policy if exists "public read comic cards" on public.comic_cards;
drop policy if exists "admin write comic cards" on public.comic_cards;
drop policy if exists "own comic cards" on public.user_comic_cards;
drop policy if exists "public read x sword elements" on public.x_sword_elements;
drop policy if exists "admin write x sword elements" on public.x_sword_elements;
drop policy if exists "own x swords" on public.user_x_swords;
drop policy if exists "public read team up collections" on public.team_up_collections;
drop policy if exists "admin write team up collections" on public.team_up_collections;
drop policy if exists "own team up collections" on public.user_team_up_collections;
drop policy if exists "public read alliance battle rotations" on public.alliance_battle_rotations;
drop policy if exists "admin write alliance battle rotations" on public.alliance_battle_rotations;
drop policy if exists "public read alliance battle conditions" on public.alliance_battle_conditions;
drop policy if exists "admin write alliance battle conditions" on public.alliance_battle_conditions;
drop policy if exists "public read effects" on public.character_effects;
drop policy if exists "admin write effects" on public.character_effects;
drop policy if exists "public read daily challenges" on public.daily_challenges;
drop policy if exists "admin write daily challenges" on public.daily_challenges;
drop policy if exists "own roster" on public.user_characters;
drop policy if exists "own character preferences" on public.user_character_preferences;
drop policy if exists "own world boss progress" on public.user_world_boss_progress;
drop policy if exists "own pvp loadouts" on public.user_pvp_loadouts;
drop policy if exists "own content settings" on public.user_content_settings;
drop policy if exists "own analytics snapshots" on public.user_analytics_snapshots;
drop policy if exists "own score entries" on public.user_score_entries;
drop policy if exists "public read score entries" on public.user_score_entries;
drop policy if exists "public read board posts" on public.board_posts;
drop policy if exists "own board posts insert" on public.board_posts;
drop policy if exists "own or admin board posts update" on public.board_posts;
drop policy if exists "own or admin board posts delete" on public.board_posts;
drop policy if exists "public read board comments" on public.board_comments;
drop policy if exists "own board comments insert" on public.board_comments;
drop policy if exists "own or admin board comments update" on public.board_comments;
drop policy if exists "own or admin board comments delete" on public.board_comments;
drop policy if exists "admin manage raw source snapshots" on public.raw_source_snapshots;
drop policy if exists "own usage logs" on public.usage_logs;
drop policy if exists "own calculator presets" on public.calculator_presets;

create policy "own profile insert" on public.app_profiles for insert with check (auth.uid() = user_id and role = 'user');
create policy "admin manage profiles" on public.app_profiles for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "own or admin read profiles" on public.app_profiles for select using (auth.uid() = user_id or public.is_admin());
create policy "own or admin update profiles" on public.app_profiles for update using (auth.uid() = user_id or public.is_admin()) with check ((auth.uid() = user_id and role = public.current_user_role()) or public.is_admin());
create policy "public read characters" on public.characters for select using (true);
create policy "admin write characters" on public.characters for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "public read character appearances" on public.character_appearances
  for select to anon, authenticated using (true);
create policy "public read appearance abilities" on public.appearance_abilities
  for select to anon, authenticated using (true);
create policy "public read appearance ability effects" on public.appearance_ability_effects
  for select to anon, authenticated using (true);
create policy "public read appearance ability coverage" on public.appearance_ability_coverage
  for select to anon, authenticated using (true);
create policy "public read uniforms" on public.uniforms for select using (true);
create policy "admin write uniforms" on public.uniforms for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "public read artifacts" on public.artifacts for select using (true);
create policy "admin write artifacts" on public.artifacts for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "public read comic cards" on public.comic_cards for select using (true);
create policy "admin write comic cards" on public.comic_cards for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "own comic cards" on public.user_comic_cards for all using (auth.uid() = user_id or public.is_admin()) with check (auth.uid() = user_id or public.is_admin());
create policy "public read x sword elements" on public.x_sword_elements for select using (true);
create policy "admin write x sword elements" on public.x_sword_elements for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "own x swords" on public.user_x_swords for all using (auth.uid() = user_id or public.is_admin()) with check (auth.uid() = user_id or public.is_admin());
create policy "public read team up collections" on public.team_up_collections for select using (true);
create policy "admin write team up collections" on public.team_up_collections for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "own team up collections" on public.user_team_up_collections for all using (auth.uid() = user_id or public.is_admin()) with check (auth.uid() = user_id or public.is_admin());
create policy "public read alliance battle rotations" on public.alliance_battle_rotations for select using (true);
create policy "admin write alliance battle rotations" on public.alliance_battle_rotations for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "public read alliance battle conditions" on public.alliance_battle_conditions for select using (true);
create policy "admin write alliance battle conditions" on public.alliance_battle_conditions for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "public read effects" on public.character_effects for select using (true);
create policy "admin write effects" on public.character_effects for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "public read daily challenges" on public.daily_challenges for select using (true);
create policy "admin write daily challenges" on public.daily_challenges for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "own roster" on public.user_characters for all using (auth.uid() = user_id or public.is_admin()) with check (auth.uid() = user_id or public.is_admin());
create policy "own character preferences" on public.user_character_preferences for all using (auth.uid() = user_id or public.is_admin()) with check (auth.uid() = user_id or public.is_admin());
create policy "own world boss progress" on public.user_world_boss_progress for all using (auth.uid() = user_id or public.is_admin()) with check (auth.uid() = user_id or public.is_admin());
create policy "own pvp loadouts" on public.user_pvp_loadouts for all using (auth.uid() = user_id or public.is_admin()) with check (auth.uid() = user_id or public.is_admin());
create policy "own content settings" on public.user_content_settings for all using (auth.uid() = user_id or public.is_admin()) with check (auth.uid() = user_id or public.is_admin());
create policy "own analytics snapshots" on public.user_analytics_snapshots for all using (auth.uid() = user_id or public.is_admin()) with check (auth.uid() = user_id or public.is_admin());
create policy "own score entries" on public.user_score_entries for all using (auth.uid() = user_id or public.is_admin()) with check (auth.uid() = user_id or public.is_admin());
create policy "public read score entries" on public.user_score_entries for select using (is_public = true);
create policy "public read board posts" on public.board_posts for select using (true);
create policy "own board posts insert" on public.board_posts for insert with check (auth.uid() = user_id);
create policy "own or admin board posts update" on public.board_posts for update using (auth.uid() = user_id or public.is_admin()) with check (auth.uid() = user_id or public.is_admin());
create policy "own or admin board posts delete" on public.board_posts for delete using (auth.uid() = user_id or public.is_admin());
create policy "public read board comments" on public.board_comments for select using (true);
create policy "own board comments insert" on public.board_comments for insert with check (auth.uid() = user_id);
create policy "own or admin board comments update" on public.board_comments for update using (auth.uid() = user_id or public.is_admin()) with check (auth.uid() = user_id or public.is_admin());
create policy "own or admin board comments delete" on public.board_comments for delete using (auth.uid() = user_id or public.is_admin());
create policy "admin manage raw source snapshots" on public.raw_source_snapshots for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "own usage logs" on public.usage_logs for all using (auth.uid() = user_id or public.is_admin()) with check (auth.uid() = user_id or public.is_admin());
create policy "own calculator presets" on public.calculator_presets for all using (auth.uid() = user_id or public.is_admin()) with check (auth.uid() = user_id or public.is_admin());

grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon, authenticated;
grant insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

alter default privileges in schema public grant select on tables to anon, authenticated;
alter default privileges in schema public grant insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;

-- The statements above are retained for legacy compatibility. These immutable
-- catalog objects deliberately expose SELECT only; ingestion runs as the
-- database owner/service role and does not rely on a public write policy.
revoke all privileges on table
  public.character_appearances,
  public.appearance_abilities,
  public.appearance_ability_effects,
  public.appearance_ability_coverage,
  public.v_uniform_skill_matrix
from anon, authenticated;

grant select on table
  public.character_appearances,
  public.appearance_abilities,
  public.appearance_ability_effects,
  public.appearance_ability_coverage,
  public.v_uniform_skill_matrix
to anon, authenticated;

-- BEGIN COLLABORATIVE CONTENT 20261017131821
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
alter table public.collab_proposals add column if not exists review_selection jsonb;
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
 ('tier-support','tier','Support 티어리스트','support',null),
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
  'proposals',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'createdBy',p.author_id,'message',p.message,'changes',p.changes,'reviewSelection',p.review_selection,'status',p.status,'reviewMessage',p.review_message,'createdAt',p.created_at,'reviewedAt',p.reviewed_at) order by p.created_at desc) from (select * from public.collab_proposals where document_id=p_document_id order by created_at desc limit 100) p),'[]'),
  'sourceRuns',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'source',s.source,'status',s.status,'summary',s.summary,'changes',s.changes,'reviewedAt',s.reviewed_at,'createdAt',s.created_at) order by s.created_at desc) from (select * from public.collab_source_runs where document_id=p_document_id order by created_at desc limit 100) s),'[]')
 ) into result;
 return result;
end;
$$;
create or replace function public.collab_manage(p_document_id text) returns jsonb
language sql stable security invoker set search_path = '' as $$ select collab_private.manage_document(p_document_id); $$;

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
create or replace function collab_private.publish_with_tier_notices(p_document_id text,p_payload jsonb,p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
  result jsonb;
begin
  if actor is null then raise exception 'sign in required' using errcode = '42501'; end if;
  result := collab_private.command(p_document_id,'publish',p_payload,p_request_id);
  if p_payload->'notifyRequesters' = 'true'::jsonb and result->>'status' = 'ok' then
    update public.collab_releases r
    set payload = jsonb_set(r.payload, '{notifyRequesters}', 'true'::jsonb)
    where r.id = (result->>'releaseId')::uuid and r.document_id = p_document_id and r.created_by = actor
      and r.payload->'notifyRequesters' is null
      and exists (select 1 from public.collab_documents d where d.id = r.document_id and d.kind = 'tier');
  end if;
  return result;
end;
$$;
revoke all on function collab_private.publish_with_tier_notices(text,jsonb,uuid) from public,anon,authenticated;
grant execute on function collab_private.publish_with_tier_notices(text,jsonb,uuid) to authenticated;

create or replace function collab_private.review_tier_request(p_document_id text,p_payload jsonb,p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
  d public.collab_documents; e public.collab_entities; req public.collab_requests;
  review_status text := p_payload->>'status';
  entity_id text := p_payload->>'entityId';
  tier_id text := p_payload->>'tierId';
  v_message text := left(coalesce(p_payload->>'message',''),2000);
  v_other_message text := left(coalesce(nullif(p_payload->>'otherMessage',''),p_payload->>'message',''),2000);
  v_summary text := coalesce(p_payload->>'summary','');
  ids uuid[]; next_payload jsonb; audit jsonb := '[]'; moved boolean := false; result jsonb;
begin
  if actor is null then raise exception 'sign in required' using errcode = '42501'; end if;
  if p_request_id is null or jsonb_typeof(p_payload) is distinct from 'object' or octet_length(p_payload::text) > 65536 or length(v_summary) > 2000 then
    raise exception 'invalid command' using errcode = '22023';
  end if;
  select * into strict d from public.collab_documents where id = p_document_id for update;
  if not collab_private.can_read(d.id) or collab_private.role_for(d.id) not in ('publisher','admin') then
    raise exception 'publisher permission required' using errcode = '42501';
  end if;
  select * into req from public.collab_requests where actor_id = actor and request_id = p_request_id;
  if found then
    if req.document_id <> d.id or req.operation <> 'review_tier_request' or req.input <> p_payload then
      raise exception 'request id reused for different command' using errcode = '22023';
    end if;
    return req.response;
  end if;
  if d.kind <> 'tier' or review_status is null or review_status not in ('accepted','rejected')
    or length(coalesce(entity_id,'')) not between 1 and 200
    or jsonb_typeof(p_payload->'proposalIds') is distinct from 'array' or jsonb_array_length(p_payload->'proposalIds') not between 1 and 100
    or (review_status = 'rejected' and length(trim(v_message)) = 0) then
    raise exception 'invalid tier review' using errcode = '22023';
  end if;
  select array_agg(distinct x::uuid) into ids from jsonb_array_elements_text(p_payload->'proposalIds') x;
  if cardinality(ids) <> jsonb_array_length(p_payload->'proposalIds') then raise exception 'duplicate proposal ids' using errcode = '22023'; end if;
  perform 1 from public.collab_proposals p where p.id = any(ids) for update;
  -- Each request must still be pending and change only this character's entry.
  if (select count(*) from public.collab_proposals p where p.id = any(ids) and p.document_id = d.id and p.status = 'pending'
      and jsonb_typeof(p.changes) = 'array' and jsonb_array_length(p.changes) = 1 and p.changes->0->>'id' = entity_id
      and p.changes->0->'payload'->>'type' = 'tier-entry') <> cardinality(ids) then
    raise exception 'proposal already reviewed or invalid' using errcode = '22023';
  end if;
  if review_status = 'accepted' then
    if length(coalesce(tier_id,'')) not between 1 and 200
      or not exists (select 1 from public.collab_proposals p where p.id = any(ids) and p.changes->0->'payload'->>'tierId' = tier_id)
      or not exists (select 1 from public.collab_entities g where g.document_id = d.id and g.id = tier_id and not g.deleted and g.payload->>'type' = 'tier-group') then
      raise exception 'invalid tier review target' using errcode = '22023';
    end if;
    select * into e from public.collab_entities where document_id = d.id and id = entity_id for update;
    if e.id is null or e.deleted then
      select p.changes->0->'payload' into next_payload from public.collab_proposals p
      where p.id = any(ids) and p.changes->0->'payload'->>'tierId' = tier_id order by p.created_at limit 1;
    elsif e.payload->>'type' is distinct from 'tier-entry' then
      raise exception 'invalid tier review target' using errcode = '22023';
    elsif e.payload->>'tierId' is distinct from tier_id then
      next_payload := e.payload;
    end if;
    if next_payload is not null then
      next_payload := jsonb_set(jsonb_set(next_payload,'{tierId}',to_jsonb(tier_id)),'{position}',to_jsonb(coalesce((
        select max((x.payload->>'position')::numeric) from public.collab_entities x
        where x.document_id = d.id and not x.deleted and x.payload->>'type' = 'tier-entry' and x.payload->>'tierId' = tier_id),0) + 1024));
      perform collab_private.validate_payload(d.kind,next_payload);
      audit := jsonb_build_array(jsonb_build_object('id',entity_id,'before',case when e.id is null then null else collab_private.entity_json(e) end,'after',next_payload));
      insert into public.collab_entities(document_id,id,payload,version,deleted,updated_by)
      values(d.id,entity_id,next_payload,coalesce(e.version,0) + 1,false,actor)
      on conflict(document_id,id) do update set payload = excluded.payload,version = excluded.version,deleted = false,updated_by = actor,updated_at = now();
      moved := true;
    end if;
  end if;
  update public.collab_proposals p
  set status = case when review_status = 'accepted' and p.changes->0->'payload'->>'tierId' = tier_id then 'accepted' else 'rejected' end,
    review_message = case when review_status = 'accepted' and p.changes->0->'payload'->>'tierId' is distinct from tier_id then v_other_message else v_message end,
    reviewed_by = actor, reviewed_at = now(), review_selection = null
  where p.id = any(ids);
  update public.collab_documents set draft_revision = draft_revision + case when moved then 1 else 0 end, updated_at = now()
  where id = d.id returning * into d;
  insert into public.collab_events(document_id,actor_id,operation,revision,summary,changes) values(d.id,actor,'review_proposal',d.draft_revision,v_summary,audit);
  result := jsonb_build_object('status','ok','documentRevision',d.draft_revision);
  insert into public.collab_requests(actor_id,request_id,document_id,operation,input,response) values(actor,p_request_id,d.id,'review_tier_request',p_payload,result);
  return result;
end;
$$;
revoke all on function collab_private.review_tier_request(text,jsonb,uuid) from public,anon,authenticated;
grant execute on function collab_private.review_tier_request(text,jsonb,uuid) to authenticated;

create or replace function public.collab_command(p_document_id text,p_operation text,p_payload jsonb,p_request_id uuid) returns jsonb
language sql security invoker set search_path = '' as $$
  select case
    when p_operation = 'publish' and p_payload->'notifyRequesters' = 'true'::jsonb
      then collab_private.publish_with_tier_notices(p_document_id,p_payload,p_request_id)
    when p_operation = 'review_tier_request'
      then collab_private.review_tier_request(p_document_id,p_payload,p_request_id)
    else collab_private.command(p_document_id,p_operation,p_payload,p_request_id) end;
$$;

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
-- END COLLABORATIVE CONTENT 20261017131821

-- BEGIN TIER CONTEXT ROLES 20261017135117
-- One appearance may legitimately be ranked for both damage and support.
-- Reject duplicate entries only inside the same tier context.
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
 if d.kind='tier' and exists(select 1 from public.collab_entities where document_id=d.id and not deleted and payload->>'type'='tier-entry' group by payload->>'tierId',payload->>'characterId',payload->>'appearanceId' having count(*)>1) then raise exception 'duplicate tier appearance' using errcode='22023'; end if;
 if d.kind='tier' and exists(select 1 from public.collab_entities where document_id=d.id and not deleted and payload->>'type'='tier-group' group by trim(payload->>'title') having count(*)>1) then raise exception 'duplicate tier group title' using errcode='22023'; end if;
 if d.kind='tier' and exists(select 1 from public.collab_entities where document_id=d.id and not deleted group by payload->>'type',payload->>'tierId',payload->>'combatType',payload->'position' having count(*)>1) then raise exception 'duplicate tier position' using errcode='22023'; end if;
 if d.kind='alliance' and exists(select 1 from public.collab_entities where document_id=d.id and not deleted group by payload->>'type',payload->>'roundNo',payload->>'teamKind' having count(*)>1) then raise exception 'duplicate battle round / team' using errcode='22023'; end if;
end;
$$;
-- END TIER CONTEXT ROLES 20261017135117

-- BEGIN ASCENT CTP 20261017193847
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
     if p_publish and coalesce(m->>'ctpId','') not in ('rage','competition','insight','liberation','ascent','conquest','greed','judgement','energy','destruction','authority','regeneration','refinement','transcendence','patience','ultimate-obelisk','none') then raise exception 'unknown battle equipment: %',m->>'ctpId' using errcode='22023'; end if;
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
-- END ASCENT CTP 20261017193847

-- BEGIN 20261203043648_require_account_invitations
create schema if not exists account_private;
revoke all on schema account_private from public, anon, authenticated;

create table if not exists account_private.signup_invites (
  email text primary key,
  token_hash bytea not null,
  expires_at timestamptz not null,
  used_at timestamptz
);
alter table account_private.signup_invites enable row level security;

create or replace function account_private.issue_signup_invite(p_email text)
returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  invite_email text := lower(trim(p_email));
  invite_code text := replace(gen_random_uuid()::text, '-', '');
  invite_expiry timestamptz := now() + interval '7 days';
begin
  if invite_email is null or length(invite_email) > 254
    or invite_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@.]+$'
    or split_part(invite_email, '@', 2) = 'mffdatahub.com' then
    raise exception 'invalid invitation email' using errcode = '22023';
  end if;

  insert into account_private.signup_invites(email, token_hash, expires_at)
  values (invite_email, sha256(convert_to(invite_code, 'UTF8')), invite_expiry)
  on conflict (email) do update set token_hash = excluded.token_hash,
    expires_at = excluded.expires_at, used_at = null;

  return jsonb_build_object('email', invite_email, 'code', invite_code, 'expiresAt', invite_expiry);
end;
$$;
revoke all on function account_private.issue_signup_invite(text) from public, anon, authenticated;

create or replace function public.create_signup_invite(p_email text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'administrator permission required' using errcode = '42501';
  end if;
  return account_private.issue_signup_invite(p_email);
end;
$$;
revoke all on function public.create_signup_invite(text) from public, anon, authenticated;
grant execute on function public.create_signup_invite(text) to authenticated;

create or replace function account_private.consume_signup_invite()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  invite_code text := lower(trim(new.raw_user_meta_data ->> 'signup_invite'));
  login_id text := lower(trim(new.raw_user_meta_data ->> 'login_id'));
  nickname text := trim(new.raw_user_meta_data ->> 'nickname');
begin
  if new.email is null or new.email_confirmed_at is not null
    or invite_code is null or invite_code !~ '^[a-f0-9]{32}$'
    or login_id is null or login_id !~ '^[a-z0-9][a-z0-9_-]{2,31}$'
    or nickname is null or length(nickname) not between 1 and 40 then
    raise exception 'valid signup invitation required' using errcode = '23514';
  end if;

  update account_private.signup_invites
  set used_at = now()
  where email = lower(trim(new.email))
    and token_hash = sha256(convert_to(invite_code, 'UTF8'))
    and used_at is null and expires_at > now();
  if not found then
    raise exception 'valid signup invitation required' using errcode = '23514';
  end if;

  new.raw_user_meta_data := new.raw_user_meta_data - 'signup_invite';
  return new;
end;
$$;
revoke all on function account_private.consume_signup_invite() from public, anon, authenticated;

drop trigger if exists require_signup_invite on auth.users;
create trigger require_signup_invite before insert on auth.users
for each row execute function account_private.consume_signup_invite();

-- Auth can reuse metadata from the signup request when it writes identities or confirms email.
create or replace function account_private.remove_invite_metadata()
returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'identities' then
    new.identity_data := new.identity_data - 'signup_invite';
  else
    new.raw_user_meta_data := new.raw_user_meta_data - 'signup_invite';
  end if;
  return new;
end;
$$;
revoke all on function account_private.remove_invite_metadata() from public, anon, authenticated;

drop trigger if exists remove_updated_signup_invite on auth.users;
create trigger remove_updated_signup_invite before update of raw_user_meta_data on auth.users
for each row when (new.raw_user_meta_data ? 'signup_invite')
execute function account_private.remove_invite_metadata();

drop trigger if exists remove_identity_signup_invite on auth.identities;
create trigger remove_identity_signup_invite before insert or update of identity_data on auth.identities
for each row when (new.identity_data ? 'signup_invite')
execute function account_private.remove_invite_metadata();
-- END 20261203043648_require_account_invitations

-- BEGIN 20261203043651_compact_personal_sync_requests
create index if not exists user_settings_requests_created_at_idx
on public.user_settings_requests(created_at);

create or replace function collab_private.save_user_settings(
  p_content_key text, p_settings jsonb, p_expected_version bigint, p_request_id uuid
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  current_row public.user_content_settings;
  req public.user_settings_requests;
  request_input jsonb;
  fingerprint jsonb;
  result jsonb;
begin
  if actor is null then raise exception 'sign in required' using errcode = '42501'; end if;
  if length(coalesce(p_content_key, '')) not between 1 and 200 or p_settings is null
    or octet_length(p_settings::text) > 1048576 or p_expected_version < 0
    or p_expected_version is null or p_request_id is null then
    raise exception 'invalid personal settings' using errcode = '22023';
  end if;

  -- Serialize writes even before the account has its first setting.
  perform 1 from public.app_profiles where user_id = actor for update;
  if not found then raise exception 'profile required' using errcode = '42501'; end if;

  request_input := jsonb_build_object('settings', p_settings, 'expectedVersion', p_expected_version);
  fingerprint := jsonb_build_object('sha256', encode(sha256(convert_to(request_input::text, 'UTF8')), 'hex'));
  select * into req from public.user_settings_requests where user_id = actor and request_id = p_request_id;
  if found then
    -- Legacy records retain the full input until their normal expiry.
    if req.content_key <> p_content_key or (req.input <> fingerprint and req.input <> request_input) then
      raise exception 'request id reused' using errcode = '22023';
    end if;
    if req.response ->> 'status' = 'ok' then return req.response - 'settings'; end if;
    return req.response;
  end if;

  select * into current_row from public.user_content_settings where user_id = actor and content_key = p_content_key;
  if coalesce(current_row.version, 0) <> p_expected_version then
    result := jsonb_build_object('status', 'conflict', 'version', coalesce(current_row.version, 0),
      'settings', current_row.settings, 'updatedAt', current_row.updated_at);
  else
    insert into public.user_content_settings(user_id, content_key, settings, version, updated_at)
    values (actor, p_content_key, p_settings, p_expected_version + 1, now())
    on conflict (user_id, content_key) do update set settings = excluded.settings,
      version = excluded.version, updated_at = now()
    returning * into current_row;
    result := jsonb_build_object('status', 'ok', 'version', current_row.version, 'updatedAt', current_row.updated_at);
  end if;

  insert into public.user_settings_requests(user_id, request_id, content_key, input, response)
  values (actor, p_request_id, p_content_key, fingerprint, result);
  return result;
end;
$$;

create or replace function public.user_settings_save(
  p_content_key text, p_settings jsonb, p_expected_version bigint, p_request_id uuid
) returns jsonb
language sql security invoker set search_path = '' as $$
  select case when packet ->> 'status' = 'ok' then packet || jsonb_build_object('settings', p_settings) else packet end
  from collab_private.save_user_settings(p_content_key, p_settings, p_expected_version, p_request_id) as saved(packet);
$$;

create or replace function public.user_settings_save_compact(
  p_content_key text, p_settings jsonb, p_expected_version bigint, p_request_id uuid
) returns jsonb
language sql security invoker set search_path = '' as $$
  select collab_private.save_user_settings(p_content_key, p_settings, p_expected_version, p_request_id);
$$;
revoke all on function public.user_settings_save_compact(text,jsonb,bigint,uuid) from public, anon, authenticated;
grant execute on function public.user_settings_save_compact(text,jsonb,bigint,uuid) to authenticated;

create extension if not exists pg_cron;
select cron.schedule('mff-prune-personal-save-requests', '15 * * * *', $job$
  delete from public.user_settings_requests
  where (user_id, request_id) in (
    select user_id, request_id from public.user_settings_requests
    where created_at < now() - interval '30 days'
    order by created_at limit 10000
  );
  delete from account_private.signup_invites where expires_at < now() - interval '30 days';
$job$);
-- END 20261203043651_compact_personal_sync_requests

-- BEGIN 20261203043654_conditional_published_content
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
-- END 20261203043654_conditional_published_content

-- BEGIN 20261203051800_organize_support_tier_contexts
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
-- END 20261203051800_organize_support_tier_contexts

-- BEGIN 20261203230000_collab_public_history
-- Release history and the caller's own proposals for anyone who can read the document.
-- collab_manage stays editor-only; this powers 업데이트 내역 and 내 요청.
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
create or replace function public.collab_history(p_document_id text) returns jsonb
language sql stable security invoker set search_path = '' as $$ select collab_private.document_history(p_document_id); $$;
revoke all on function collab_private.document_history(text),public.collab_history(text) from public;
grant execute on function collab_private.document_history(text),public.collab_history(text) to anon,authenticated;
-- END 20261203230000_collab_public_history

-- BEGIN 20261210073000_fix_alliance_species_tag_validation
-- Fix ABX/ABL publication validation when round conditions list species in requiredTags.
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
-- END 20261210073000_fix_alliance_species_tag_validation

-- BEGIN 20261214100000_harden_member_content
-- Server-side rules for rows members write directly through the API (board, profile, score entries).
-- Roles change only from the Supabase dashboard/SQL editor, author names come from the profile,
-- only administrators pin posts, timestamps are server-set, and text sizes are bounded.
-- NOT VALID keeps existing rows as they are; new writes are checked.

-- No API caller (anon/authenticated, administrators included) can grant or remove a role,
-- or move a profile to another user or login ID. The signup trigger and SQL editor run as
-- privileged roles and are unaffected.
create or replace function public.guard_profile_identity() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' and new.role <> 'user' then
      raise exception 'role changes require the database console' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and (new.role is distinct from old.role or new.user_id is distinct from old.user_id or new.login_id is distinct from old.login_id) then
      raise exception 'role and login changes require the database console' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_profile_identity() from public, anon, authenticated;
drop trigger if exists app_profiles_identity_guard on public.app_profiles;
create trigger app_profiles_identity_guard before insert or update on public.app_profiles
for each row execute function public.guard_profile_identity();

create or replace function public.guard_board_post() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  privileged boolean := public.is_admin() or current_user not in ('anon', 'authenticated');
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    if not privileged then new.is_pinned := false; end if;
  else
    new.user_id := old.user_id;
    new.created_at := old.created_at;
    if not privileged then new.is_pinned := old.is_pinned; end if;
  end if;
  new.updated_at := now();
  new.author_nickname := coalesce((select p.nickname from public.app_profiles p where p.user_id = new.user_id), new.author_nickname);
  return new;
end;
$$;

create or replace function public.guard_board_comment() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
  else
    new.user_id := old.user_id;
    new.post_id := old.post_id;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  new.author_nickname := coalesce((select p.nickname from public.app_profiles p where p.user_id = new.user_id), new.author_nickname);
  return new;
end;
$$;

revoke all on function public.guard_board_post() from public, anon, authenticated;
revoke all on function public.guard_board_comment() from public, anon, authenticated;

drop trigger if exists board_posts_guard on public.board_posts;
create trigger board_posts_guard before insert or update on public.board_posts
for each row execute function public.guard_board_post();

drop trigger if exists board_comments_guard on public.board_comments;
create trigger board_comments_guard before insert or update on public.board_comments
for each row execute function public.guard_board_comment();

do $$
declare
  rule record;
begin
  for rule in select * from (values
    ('board_posts', 'board_posts_size_check', 'char_length(title) between 1 and 120 and char_length(body) between 1 and 10000 and char_length(category) between 1 and 40'),
    ('board_comments', 'board_comments_size_check', 'char_length(body) between 1 and 2000'),
    ('app_profiles', 'app_profiles_size_check', 'char_length(nickname) between 1 and 40 and (avatar_url is null or (char_length(avatar_url) <= 500 and avatar_url ~ ''^https://''))'),
    ('user_score_entries', 'user_score_entries_size_check', 'coalesce(char_length(player_nickname), 0) <= 40 and coalesce(char_length(memo), 0) <= 1000 and coalesce(octet_length(team::text), 0) <= 20000')
  ) as r(tbl, name, expr) loop
    if not exists (select 1 from pg_constraint where conname = rule.name and conrelid = format('public.%I', rule.tbl)::regclass) then
      execute format('alter table public.%I add constraint %I check (%s) not valid', rule.tbl, rule.name, rule.expr);
    end if;
  end loop;
end $$;
-- One member can keep at most 100 personal settings keys (the app uses about 30).
create or replace function public.limit_user_settings() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if not exists (select 1 from public.user_content_settings s where s.user_id = new.user_id and s.content_key = new.content_key)
    and (select count(*) from public.user_content_settings s where s.user_id = new.user_id) >= 100 then
    raise exception 'personal settings limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;
revoke all on function public.limit_user_settings() from public, anon, authenticated;
drop trigger if exists user_content_settings_limit on public.user_content_settings;
create trigger user_content_settings_limit before insert on public.user_content_settings
for each row execute function public.limit_user_settings();

-- Member tables the web app does not use stay readable under RLS but are not writable through the API.
-- (Re-running supabase/admin-access.sql grants writes again; repeat this block afterwards.)
do $$
declare
  t text;
begin
  foreach t in array array['user_comic_cards','user_x_swords','user_team_up_collections','user_characters','user_character_preferences',
    'user_world_boss_progress','user_pvp_loadouts','user_analytics_snapshots','usage_logs','calculator_presets'] loop
    if to_regclass(format('public.%I', t)) is not null then
      execute format('revoke insert, update, delete, truncate on public.%I from anon, authenticated', t);
    end if;
  end loop;
end $$;
-- The signup trigger function is not an API endpoint (triggers fire without EXECUTE).
revoke execute on function public.handle_new_user() from public, anon, authenticated;
-- END 20261214100000_harden_member_content
