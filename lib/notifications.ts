import "server-only";

import { sql } from "@/lib/db";
import type { NotificationKind } from "@/lib/notifications-i18n";

type Notice = {
  type: NotificationKind;
  title: string;
  message?: string | null;
  link?: string | null;
  /** Who caused it; their photo is shown next to the notification. */
  actorId?: string | null;
};

/** In-app notifications. Best-effort: a failure here never breaks the user's action. */
export async function notifyUsers(userIds: string[], notice: Notice) {
  const ids = Array.from(new Set(userIds.filter(Boolean))).filter((id) => id !== notice.actorId);
  if (ids.length === 0) return;
  await sql`
    insert into notifications (user_id, type, title, message, link, actor_id)
    select id, ${notice.type}, ${notice.title.slice(0, 200)}, ${notice.message?.slice(0, 280) ?? null}, ${notice.link ?? null}, ${notice.actorId ?? null}
    from unnest(${ids}::uuid[]) as id
  `.catch((error) => console.error("notifyUsers failed", error));
}

/**
 * For things that repeat on the same item (reactions): while the earlier
 * notification is still unread, it is updated instead of adding a new one —
 * newest person's name, a running count ("and 2 others"), moved to the top.
 * The same person reacting again doesn't count twice.
 */
export async function notifyStacked(userId: string | null, notice: Notice & { link: string; actorId: string }) {
  if (!userId || userId === notice.actorId) return;
  try {
    const [open] = await sql`
      select id, actor_id from notifications
      where user_id = ${userId} and type = ${notice.type} and link = ${notice.link} and read_at is null
      order by created_at desc
      limit 1
    `;
    if (open) {
      if (open.actor_id === notice.actorId) return;
      await sql`
        update notifications
        set title = ${notice.title.slice(0, 200)}, actor_id = ${notice.actorId}, group_count = group_count + 1, created_at = now()
        where id = ${open.id}
      `;
      return;
    }
    // Already told about this person on this item recently (read or not): stay quiet.
    const [recent] = await sql`
      select 1 from notifications
      where user_id = ${userId} and type = ${notice.type} and link = ${notice.link} and actor_id = ${notice.actorId}
        and created_at > now() - interval '1 day'
      limit 1
    `;
    if (recent) return;
    await notifyUsers([userId], notice);
  } catch (error) {
    console.error("notifyStacked failed", error);
  }
}

/** Every admin, except the person who triggered it. */
export async function notifyAdmins(notice: Notice, exceptUserId?: string | null) {
  const rows = await sql`select id from profiles where role = 'ADMIN'`.catch(() => [] as { id: string }[]);
  await notifyUsers(
    rows.map((r) => r.id as string).filter((id) => id !== exceptUserId),
    notice,
  );
}

/** Marks the viewer's notifications that point at a page as read (they're looking at it now). */
export async function markReadByLink(userId: string, linkPrefix: string) {
  const rows = await sql`
    update notifications set read_at = now()
    where user_id = ${userId} and read_at is null and (link = ${linkPrefix} or link like ${`${linkPrefix}#%`} or link like ${`${linkPrefix}?%`})
    returning id
  `.catch(() => [] as unknown[]);
  return rows.length;
}
