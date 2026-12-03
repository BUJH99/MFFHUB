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
