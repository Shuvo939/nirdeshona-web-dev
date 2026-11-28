-- ============================================================
-- 1. One report system for posts, comments, projects, members and the site.
-- 2. Comment replies keep who they answer (mention_user_id), shown as "@Name"
--    in front of the text instead of being typed into it.
-- 3. Notifications know who caused them (actor_id) and can stack repeats
--    ("Rahim and 2 others reacted…") with group_count.
-- All tables stay server-only (RLS on, no policies, no API grants).
-- ============================================================

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('post', 'comment', 'project', 'user', 'site')),
  target_id uuid,
  page_url text check (page_url is null or char_length(page_url) <= 500),
  reason text not null check (reason in (
    'spam', 'harassment', 'hate', 'violence', 'sexual', 'misinformation',
    'copyright', 'privacy', 'impersonation', 'off_topic', 'broken', 'wrong_info', 'other'
  )),
  details text check (details is null or char_length(details) <= 1000),
  reporter_id uuid references public.profiles(id) on delete set null,
  reporter_email text check (reporter_email is null or char_length(reporter_email) <= 255),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  resolved_by uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  admin_note text check (admin_note is null or char_length(admin_note) <= 1000),
  created_at timestamptz not null default now(),
  constraint reports_target_needed check (target_type = 'site' or target_id is not null),
  constraint reports_other_needs_details check (reason <> 'other' or char_length(trim(coalesce(details, ''))) >= 5)
);
-- One open report per person and thing; reporting again updates it.
create unique index reports_one_open_per_reporter
  on public.reports (target_type, target_id, reporter_id)
  where status = 'open' and reporter_id is not null and target_id is not null;
create index reports_status_created on public.reports (status, created_at desc);
create index reports_target on public.reports (target_type, target_id);

alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;

-- Existing comment reports move over (the old table stays for the Bin's snapshots).
insert into public.reports (target_type, target_id, reason, details, reporter_id, status, resolved_at, created_at)
select 'comment', r.comment_id,
       case r.reason
         when 'Spam or advertising' then 'spam'
         when 'Harassment or hate' then 'harassment'
         when 'False information' then 'misinformation'
         when 'Off-topic' then 'off_topic'
         else 'other'
       end,
       case when r.reason in ('Spam or advertising', 'Harassment or hate', 'False information', 'Off-topic') then null
            when char_length(trim(r.reason)) >= 5 then r.reason
            else 'Reported before details were collected'
       end,
       r.reporter_id,
       case when r.resolved_at is null then 'open' else 'resolved' end,
       r.resolved_at,
       r.created_at
from public.comment_reports r;

-- Replies: who is being answered.
alter table public.comments
  add column if not exists mention_user_id uuid references public.profiles(id) on delete set null;

-- Notifications: who did it, and how many stacked into this row.
alter table public.notifications
  add column if not exists actor_id uuid references public.profiles(id) on delete set null,
  add column if not exists group_count integer not null default 1;
create index if not exists idx_notifications_user_created on public.notifications (user_id, created_at desc);
