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
