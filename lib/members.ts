import "server-only";

import { sql } from "@/lib/db";

/*
 * Public member profiles (/members, /members/[id]).
 * Only what is already public on the site is shown: name, photo, company,
 * bio, join date, the Team badge, visible comments and published posts.
 * Email, phone and client relationships never appear. Suspended accounts
 * have no public profile.
 */

export type MemberCard = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  company: string | null;
  bio: string | null;
  is_team: boolean;
  joined_at: string;
  comment_count: number;
  post_count: number;
};

export type MemberComment = {
  id: string;
  content: string;
  created_at: string;
  post_slug: string;
  post_title: string;
};

export type MemberPost = { slug: string; title: string; published_at: string; views_count: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isMemberId = (id: string) => UUID.test(id);

const titleCol = (locale: "bn" | "en") => (locale === "bn" ? sql`coalesce(nullif(po.title_bn, ''), po.title)` : sql`po.title`);

export async function getMember(id: string) {
  if (!isMemberId(id)) return null;
  const [row] = await sql`
    select p.id, p.full_name, p.avatar_url, p.company, p.bio, p.role = 'ADMIN' as is_team, p.created_at as joined_at,
           (select count(*)::int from comments c join posts po on po.id = c.post_id
             where c.user_id = p.id and c.status = 'visible' and po.status = 'published') as comment_count,
           (select count(*)::int from posts po where po.author_id = p.id and po.status = 'published') as post_count,
           (select count(*)::int from comment_likes l join comments c on c.id = l.comment_id
             where c.user_id = p.id and c.status = 'visible') as reactions_received
    from profiles p
    where p.id = ${id} and not p.is_banned
  `;
  return (row ?? null) as (MemberCard & { reactions_received: number }) | null;
}

export async function getMemberComments(id: string, locale: "bn" | "en", limit = 10) {
  return (await sql`
    select c.id, c.content, c.created_at, po.slug as post_slug, ${titleCol(locale)} as post_title
    from comments c
    join posts po on po.id = c.post_id
    where c.user_id = ${id} and c.status = 'visible' and po.status = 'published'
    order by c.created_at desc
    limit ${limit}
  `) as unknown as MemberComment[];
}

export async function getMemberPosts(id: string, locale: "bn" | "en", limit = 6) {
  return (await sql`
    select po.slug, ${titleCol(locale)} as title, po.published_at, po.views_count::int as views_count
    from posts po
    where po.author_id = ${id} and po.status = 'published'
    order by po.published_at desc nulls last
    limit ${limit}
  `) as unknown as MemberPost[];
}

export const MEMBERS_PER_PAGE = 24;

/** Members with public activity (a visible comment or a published post), most active first. */
export async function listMembers({ q, page }: { q: string; page: number }) {
  const term = q.trim().slice(0, 80);
  const like = `%${term.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
  const offset = (Math.max(1, page) - 1) * MEMBERS_PER_PAGE;
  const rows = (await sql`
    with active as (
      select p.id, p.full_name, p.avatar_url, p.company, p.bio, p.role = 'ADMIN' as is_team, p.created_at as joined_at,
             (select count(*)::int from comments c join posts po on po.id = c.post_id
               where c.user_id = p.id and c.status = 'visible' and po.status = 'published') as comment_count,
             (select count(*)::int from posts po where po.author_id = p.id and po.status = 'published') as post_count
      from profiles p
      where not p.is_banned
        and (${term} = '' or p.full_name ilike ${like} or p.company ilike ${like})
    )
    select *, count(*) over ()::int as total
    from active
    where comment_count > 0 or post_count > 0 or is_team
    order by is_team desc, (post_count * 5 + comment_count) desc, joined_at asc
    limit ${MEMBERS_PER_PAGE} offset ${offset}
  `) as unknown as (MemberCard & { total: number })[];
  return { members: rows as MemberCard[], total: rows[0]?.total ?? 0 };
}
