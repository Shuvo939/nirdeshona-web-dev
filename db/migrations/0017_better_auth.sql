-- Move sign-in from Supabase Auth to Better Auth (lib/auth/server.ts).
--
-- Better Auth keeps its data in four tables of our own. Existing users are
-- copied with the same ids, so profiles, comments, tickets and everything
-- else that points at a user keeps working. Password hashes are bcrypt from
-- Supabase and stay valid (lib/auth/password.ts verifies both formats).
--
-- Supabase's auth.* tables are left untouched, so this can be rolled back
-- by pointing profiles_id_fkey at auth.users again.

create table public.users (
  id uuid primary key default gen_random_uuid(),
  name text not null default '',
  email text not null unique,
  email_verified boolean not null default false,
  image text,
  last_sign_in_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  token text not null unique,
  expires_at timestamptz not null,
  ip_address text,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index sessions_user_id_idx on public.sessions (user_id);

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  account_id text not null,
  provider_id text not null,
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  password text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider_id, account_id)
);
create index accounts_user_id_idx on public.accounts (user_id);

create table public.verifications (
  id uuid primary key default gen_random_uuid(),
  identifier text not null,
  value text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index verifications_identifier_idx on public.verifications (identifier);

-- Server-only tables: no access through Supabase's public API.
alter table public.users enable row level security;
alter table public.sessions enable row level security;
alter table public.accounts enable row level security;
alter table public.verifications enable row level security;
revoke all on public.users, public.sessions, public.accounts, public.verifications from anon, authenticated;

-- Copy existing users (same ids).
insert into public.users (id, name, email, email_verified, last_sign_in_at, created_at, updated_at)
select u.id,
       coalesce(nullif(p.full_name, ''), u.raw_user_meta_data ->> 'full_name', ''),
       lower(u.email),
       u.email_confirmed_at is not null,
       u.last_sign_in_at,
       u.created_at,
       coalesce(u.updated_at, u.created_at)
from auth.users u
left join public.profiles p on p.id = u.id
where u.email is not null and u.deleted_at is null;

-- Email + password sign-ins.
insert into public.accounts (id, user_id, account_id, provider_id, password, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, 'credential', u.encrypted_password, u.created_at, now()
from auth.users u
join public.users nu on nu.id = u.id
where coalesce(u.encrypted_password, '') <> '';

-- Google sign-ins (account_id is Google's user id, the token's `sub`).
insert into public.accounts (id, user_id, account_id, provider_id, created_at, updated_at)
select gen_random_uuid(), i.user_id, i.provider_id, 'google', now(), now()
from auth.identities i
join public.users nu on nu.id = i.user_id
where i.provider = 'google'
on conflict (provider_id, account_id) do nothing;

-- Profiles now belong to public.users.
alter table public.profiles drop constraint profiles_id_fkey;
alter table public.profiles
  add constraint profiles_id_fkey foreign key (id) references public.users(id) on delete cascade;

-- Every new user gets a profile, as the auth.users trigger did before.
create or replace function public.handle_new_app_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(new.name, ''))
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_app_user() from public, anon, authenticated;

create trigger on_app_user_created
  after insert on public.users
  for each row execute function public.handle_new_app_user();
