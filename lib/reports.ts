import "server-only";

import { sql } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { notifyUsers } from "@/lib/notifications";
import { REASON_LABEL, TARGET_LABEL, type ReportReason, type ReportTarget } from "@/lib/report-reasons";
import { site } from "@/lib/site";

export type MyReport = {
  id: string;
  target_type: ReportTarget;
  reason: ReportReason;
  details: string | null;
  page_url: string | null;
  status: "open" | "resolved" | "dismissed";
  admin_note: string | null;
  created_at: string;
  resolved_at: string | null;
  target_title: string | null;
  target_link: string | null;
};

/** Title and public link of what a report is about (null when it's gone). */
export const targetColumns = sql`
  case r.target_type
    when 'post' then (select title from posts where id = r.target_id)
    when 'project' then (select title from projects where id = r.target_id)
    when 'user' then (select coalesce(nullif(full_name, ''), 'A member') from profiles where id = r.target_id)
    when 'comment' then (select left(content, 160) from comments where id = r.target_id)
  end as target_title,
  case r.target_type
    when 'post' then (select '/blog/' || slug from posts where id = r.target_id and status = 'published')
    when 'project' then (select '/projects/' || slug from projects where id = r.target_id)
    when 'user' then '/members/' || r.target_id
    when 'comment' then (select '/blog/' || p.slug || '#comment-' || c.id from comments c join posts p on p.id = c.post_id where c.id = r.target_id and c.status = 'visible')
    else r.page_url
  end as target_link
`;

export async function getMyReports(userId: string): Promise<MyReport[]> {
  const rows = await sql`
    select r.id, r.target_type, r.reason, r.details, r.page_url, r.status, r.admin_note,
           r.created_at, r.resolved_at, ${targetColumns}
    from reports r
    where r.reporter_id = ${userId}
    order by (r.status = 'open') desc, r.created_at desc
    limit 100
  `;
  return (rows as unknown as MyReport[]).map((r) => ({
    ...r,
    created_at: new Date(r.created_at).toISOString(),
    resolved_at: r.resolved_at ? new Date(r.resolved_at).toISOString() : null,
  }));
}

/**
 * Tells the people who sent these reports that the team has handled them:
 * a notification for members, an email for visitors who left an address.
 */
export async function tellReporters(reportIds: string[], actorId: string) {
  if (reportIds.length === 0) return;
  const rows = (await sql`
    select r.id, r.reporter_id, r.reporter_email, r.target_type, r.reason, r.status, r.admin_note,
           ${targetColumns}
    from reports r
    where r.id = any(${reportIds}::uuid[]) and r.status <> 'open'
  `) as unknown as (MyReport & { reporter_id: string | null; reporter_email: string | null })[];

  for (const r of rows) {
    const what = TARGET_LABEL[r.target_type].en;
    const title = r.status === "resolved" ? `Your ${what} report was resolved` : `Your ${what} report was reviewed`;
    const message =
      r.admin_note ??
      (r.status === "resolved" ? "Thanks — we've taken action." : "We looked into it and found nothing that breaks our rules.");
    if (r.reporter_id) {
      await notifyUsers([r.reporter_id], { type: "report", title, message, link: "/reports", actorId });
    } else if (r.reporter_email) {
      await sendEmail({
        to: r.reporter_email,
        subject: r.status === "resolved" ? "The problem you reported has been fixed" : "We looked into your report",
        heading: r.status === "resolved" ? "Thanks — it's fixed" : "We looked into your report",
        body: [
          `You reported: ${REASON_LABEL[r.reason].en}${r.target_link ? ` (${r.target_link.startsWith("/") ? site.url + r.target_link : r.target_link})` : ""}`,
          message,
        ].join("\n"),
        cta: { label: "Visit the website", url: site.url },
      }).catch(() => undefined);
    }
  }
}
