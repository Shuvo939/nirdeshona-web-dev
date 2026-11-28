-- Replace the "celebrate" reaction with "haha" (Facebook's laughing face).
-- Existing celebrate reactions become haha so nobody's reaction disappears.
alter table public.post_reactions drop constraint if exists post_reactions_reaction_type_check;
alter table public.comment_likes drop constraint if exists comment_likes_reaction_type_check;

update public.post_reactions set reaction_type = 'haha' where reaction_type = 'celebrate';
update public.comment_likes set reaction_type = 'haha' where reaction_type = 'celebrate';

alter table public.post_reactions add constraint post_reactions_reaction_type_check
  check (reaction_type in ('like', 'love', 'helpful', 'haha', 'wow', 'sad'));
alter table public.comment_likes add constraint comment_likes_reaction_type_check
  check (reaction_type in ('like', 'love', 'helpful', 'haha', 'wow', 'sad'));
