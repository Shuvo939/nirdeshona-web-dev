import "server-only";

import type { ProjectCardData } from "@/app/components/project-card";
import { sql } from "@/lib/db";
import { tcol } from "@/lib/i18n/sql";
import { normalizeUsername } from "@/lib/usernames";

/*
 * Public member profiles (/members, /members/[id]).
 * Shown: name, photo, company, bio, join date, the Team / Client badges,
 * the projects of the clients they belong to, visible comments and
 * published posts. Email and phone never appear. Suspended accounts have
 * no public profile.
 */

export type MemberCard = {
  id: string;
  username: string | null;
  full_name: string | null;
  avatar_url: string | null;
  company: string | null;
  bio: string | null;
  is_team: boolean;
  is_client: boolean;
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

/**
 * Finds a member by id, username or a username they used before.
 * `canonical` is the handle the URL should use (username when set).
 */
export async function resolveMember(handle: string) {
  const raw = decodeURIComponent(handle).trim();
  let id: string | null = null;
  if (isMemberId(raw)) id = raw;
  else {
    const name = normalizeUsername(raw);
    if (!/^[a-z0-9._]{3,30}$/.test(name)) return null;
    const [row] = await sql`
      select id from profiles where username = ${name}
      union all
      select user_id from username_redirects where username = ${name}
      limit 1
    `;
    id = (row?.id as string | undefined) ?? null;
  }
  if (!id) return null;
  const member = await getMember(id);
  return member ? { member, canonical: member.username || member.id } : null;
}

export async function getMember(id: string) {
  if (!isMemberId(id)) return null;
  const [row] = await sql`
    select p.id, p.username, p.full_name, p.avatar_url, p.company, p.bio, p.role = 'ADMIN' as is_team, p.created_at as joined_at,
           exists (select 1 from client_members cm where cm.user_id = p.id) as is_client,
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
      select p.id, p.username, p.full_name, p.avatar_url, p.company, p.bio, p.role = 'ADMIN' as is_team, p.created_at as joined_at,
             exists (select 1 from client_members cm where cm.user_id = p.id) as is_client,
             (select count(*)::int from comments c join posts po on po.id = c.post_id
               where c.user_id = p.id and c.status = 'visible' and po.status = 'published') as comment_count,
             (select count(*)::int from posts po where po.author_id = p.id and po.status = 'published') as post_count
      from profiles p
      where not p.is_banned
        and (${term} = '' or p.full_name ilike ${like} or p.company ilike ${like} or p.username ilike ${like})
    )
    select *, count(*) over ()::int as total
    from active
    where comment_count > 0 or post_count > 0 or is_team or is_client
    order by is_team desc, (post_count * 5 + comment_count) desc, joined_at asc
    limit ${MEMBERS_PER_PAGE} offset ${offset}
  `) as unknown as (MemberCard & { total: number })[];
  return { members: rows as MemberCard[], total: rows[0]?.total ?? 0 };
}

/** The organisations (clients) a member belongs to, with their projects. */
export async function getMemberProjects(id: string, locale: "bn" | "en") {
  const rows = (await sql`
    select c.id as client_id, c.name as client_name, c.logo_url as client_logo,
           pr.id, pr.slug, ${tcol(locale, "pr.title")} as title, ${tcol(locale, "pr.short_description")} as short_description,
           pr.category, pr.status::text as status, pr.progress_percent, pr.cover_image_url, pr.featured
    from client_members cm
    join clients c on c.id = cm.client_id
    left join projects pr on pr.client_id = c.id
    where cm.user_id = ${id}
    order by c.name, pr.featured desc nulls last, pr.updated_at desc nulls last
  `) as unknown as (ProjectCardData & { client_id: string; client_name: string; client_logo: string | null })[];
  const clients = new Map<string, { name: string; logo: string | null; projects: ProjectCardData[] }>();
  for (const r of rows) {
    const entry = clients.get(r.client_id) ?? { name: r.client_name, logo: r.client_logo, projects: [] };
    if (r.id) entry.projects.push({ ...r, client_name: r.client_name });
    clients.set(r.client_id, entry);
  }
  return Array.from(clients.values());
}
