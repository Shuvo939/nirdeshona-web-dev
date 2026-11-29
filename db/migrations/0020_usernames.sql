-- Public profile usernames: /members/<username> instead of /members/<id>.
-- Lowercase letters, digits, "." and "_", 3–30 characters, starting and ending
-- with a letter or digit, no doubled separators. Reserved names are checked in code.
alter table public.profiles add column if not exists username text;

alter table public.profiles
  add constraint profiles_username_format check (
    username is null
    or (username ~ '^[a-z0-9][a-z0-9._]{1,28}[a-z0-9]$' and username !~ '[._]{2}')
  );

create unique index if not exists profiles_username_key on public.profiles (username);

-- Old usernames keep working: links to a previous name redirect to the member.
create table if not exists public.username_redirects (
  username text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists username_redirects_user on public.username_redirects (user_id);

alter table public.username_redirects enable row level security;
revoke all on public.username_redirects from anon, authenticated;
