"use server";

import { revalidatePath } from "next/cache";

import { logActivity } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/require-admin";
import { sql } from "@/lib/db";
import { refreshPublicContent } from "@/lib/public-cache";
import { tellReporters } from "@/lib/reports";

const UUID = /^[0-9a-f-]{36}$/i;

/** Close a report as handled ("resolved") or not a problem ("dismissed"), or open it again. */
export async function setReportStatus(id: string, status: "open" | "resolved" | "dismissed", formData?: FormData) {
  const { userId } = await requireAdmin();
  if (!UUID.test(id)) return;
  const note = String(formData?.get("note") ?? "").trim().slice(0, 1000) || null;
  const [row] = await sql`
    update reports
    set status = ${status},
        resolved_by = ${status === "open" ? null : userId},
        resolved_at = ${status === "open" ? null : new Date()},
        admin_note = coalesce(${note}, admin_note)
    where id = ${id}
    returning target_type, reason
  `;
  if (row) {
    await logActivity(userId, {
      action: `report.${status === "open" ? "reopen" : status}`,
      entity: "report",
      entityId: id,
      summary: `${status === "open" ? "Reopened" : status === "resolved" ? "Resolved" : "Dismissed"} a ${row.target_type} report (${row.reason})`,
    });
    if (status !== "open") await tellReporters([id], userId);
  }
  revalidatePath("/admin/reports");
  revalidatePath("/admin", "layout");
}

/** Quick fix for a reported comment: hide it and close every open report on it. */
export async function hideReportedComment(reportId: string) {
  const { userId } = await requireAdmin();
  if (!UUID.test(reportId)) return;
  const [r] = await sql`select target_id from reports where id = ${reportId} and target_type = 'comment'`;
  if (!r) return;
  await sql`update comments set status = 'hidden', updated_at = now() where id = ${r.target_id}`;
  const closed = await sql`
    update reports set status = 'resolved', resolved_by = ${userId}, resolved_at = now()
    where target_type = 'comment' and target_id = ${r.target_id} and status = 'open'
    returning id
  `;
  await tellReporters(closed.map((x) => x.id as string), userId);
  await logActivity(userId, { action: "comment.hide", entity: "comment", entityId: r.target_id, summary: "Hid a reported comment" });
  revalidatePath("/admin/reports");
  revalidatePath("/admin", "layout");
  refreshPublicContent();
}

/** Quick fix for a reported member: suspend them and close every open report on them. */
export async function suspendReportedUser(reportId: string) {
  const { userId } = await requireAdmin();
  if (!UUID.test(reportId)) return;
  const [r] = await sql`select target_id from reports where id = ${reportId} and target_type = 'user'`;
  if (!r || r.target_id === userId) return;
  await sql`update profiles set is_banned = true where id = ${r.target_id} and role <> 'ADMIN'`;
  const closed = await sql`
    update reports set status = 'resolved', resolved_by = ${userId}, resolved_at = now()
    where target_type = 'user' and target_id = ${r.target_id} and status = 'open'
    returning id
  `;
  await tellReporters(closed.map((x) => x.id as string), userId);
  await logActivity(userId, { action: "user.suspend", entity: "user", entityId: r.target_id, summary: "Suspended a reported member" });
  revalidatePath("/admin/reports");
  revalidatePath("/admin", "layout");
}
