"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";

import { getSessionUser } from "@/lib/auth/session";
import { verifyCaptcha } from "@/lib/captcha";
import { sql } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { msg } from "@/lib/i18n/server";
import { notifyAdmins } from "@/lib/notifications";
import { allowRequest, ipHash } from "@/lib/rate-limit";
import { DETAILS_MAX, DETAILS_MIN, REASON_LABEL, REASONS_FOR, REPORT_TARGETS, TARGET_LABEL, type ReportReason, type ReportTarget } from "@/lib/report-reasons";
import { site } from "@/lib/site";

type Result = { ok: true; id?: string } | { ok: false; error: string; needLogin?: boolean; captcha?: boolean };

const Schema = z.object({
  targetType: z.enum(REPORT_TARGETS),
  targetId: z.guid().nullable(),
  reason: z.string(),
  details: z.string().trim().max(DETAILS_MAX).optional().default(""),
  pageUrl: z.string().trim().max(500).optional().default(""),
  contactEmail: z.union([z.literal(""), z.email().max(255)]).optional().default(""),
  captchaToken: z.string().optional(),
  captchaAnswer: z.string().optional(),
});

/** Looks the target up and returns a short English description for the admins, or null if it doesn't exist. */
async function describeTarget(type: ReportTarget, id: string | null): Promise<{ summary: string; ownerId: string | null } | null> {
  if (type === "site") return { summary: "Website problem", ownerId: null };
  if (!id) return null;
  if (type === "post") {
    const [r] = await sql`select title, author_id from posts where id = ${id} and status = 'published'`;
    return r ? { summary: `Article “${r.title}”`, ownerId: r.author_id } : null;
  }
  if (type === "comment") {
    const [r] = await sql`select c.content, c.user_id from comments c where c.id = ${id} and c.status = 'visible'`;
    return r ? { summary: `Comment “${String(r.content).slice(0, 120)}”`, ownerId: r.user_id } : null;
  }
  if (type === "project") {
    const [r] = await sql`select title from projects where id = ${id}`;
    return r ? { summary: `Project “${r.title}”`, ownerId: null } : null;
  }
  const [r] = await sql`select coalesce(nullif(full_name, ''), 'A member') as name from profiles where id = ${id} and not is_banned`;
  return r ? { summary: `Member ${r.name}`, ownerId: id } : null;
}

/**
 * One entry point for every report: posts, comments, projects, members and
 * "something on the website is wrong". Content reports need an account;
 * website reports also work signed out, behind the captcha.
 * Admins get an in-app notification and an email.
 */
export async function submitReport(input: z.input<typeof Schema>): Promise<Result> {
  const parsed = Schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: await msg("Please check the report and try again.", "রিপোর্টটি দেখে আবার চেষ্টা করুন।") };
  const { targetType, targetId, details, pageUrl } = parsed.data;
  const reason = parsed.data.reason as ReportReason;
  if (!REASONS_FOR[targetType].includes(reason)) return { ok: false, error: await msg("Choose a reason.", "একটি কারণ বেছে নিন।") };
  if (reason === "other" && details.length < DETAILS_MIN) {
    return { ok: false, error: await msg("Please describe the problem in a few words.", "সমস্যাটি কয়েক কথায় লিখুন।") };
  }

  const user = await getSessionUser();
  if (targetType !== "site" && !user) {
    return { ok: false, needLogin: true, error: await msg("Log in to report this.", "রিপোর্ট করতে লগইন করুন।") };
  }
  if (targetType === "site") {
    const captcha = await verifyCaptcha(parsed.data.captchaToken, parsed.data.captchaAnswer);
    if (!captcha.ok) return { ok: false, captcha: true, error: captcha.error };
  }
  if (targetType === "user" && targetId === user?.id) {
    return { ok: false, error: await msg("You can't report yourself.", "নিজেকে রিপোর্ট করা যায় না।") };
  }

  const h = await headers();
  if (!(await allowRequest("report", user?.id ?? ipHash(h), 10, 3600))) {
    return { ok: false, error: await msg("You've sent a lot of reports. Please try again later.", "অনেকগুলো রিপোর্ট পাঠিয়েছেন। কিছুক্ষণ পরে আবার চেষ্টা করুন।") };
  }

  const target = await describeTarget(targetType, targetType === "site" ? null : targetId);
  if (!target) return { ok: false, error: await msg("This no longer exists.", "এটি আর নেই।") };
  if (target.ownerId && target.ownerId === user?.id && targetType !== "site") {
    return { ok: false, error: await msg("You can't report your own content.", "নিজের লেখা বা মন্তব্য রিপোর্ট করা যায় না।") };
  }

  // Page address: a path from the dialog, or whatever the visitor typed on /report.
  const cleanUrl = !pageUrl
    ? null
    : pageUrl.startsWith("/") || /^https?:\/\//i.test(pageUrl)
      ? pageUrl.slice(0, 500)
      : `https://${pageUrl}`.slice(0, 500);
  const replyTo = user?.email ?? (parsed.data.contactEmail || null);
  const detailText = details || null;

  // Reporting the same thing again updates the open report instead of adding another.
  const [row] =
    user && targetId && targetType !== "site"
      ? await sql`
          insert into reports (target_type, target_id, page_url, reason, details, reporter_id)
          values (${targetType}, ${targetId}, ${cleanUrl}, ${reason}, ${detailText}, ${user.id})
          on conflict (target_type, target_id, reporter_id) where status = 'open' and reporter_id is not null and target_id is not null
          do update set reason = excluded.reason, details = excluded.details, page_url = excluded.page_url, created_at = now()
          returning id, (xmax = 0) as inserted
        `
      : await sql`
          insert into reports (target_type, target_id, page_url, reason, details, reporter_id, reporter_email)
          values (${targetType}, ${targetType === "site" ? null : targetId}, ${cleanUrl}, ${reason}, ${detailText}, ${user?.id ?? null}, ${replyTo})
          returning id, true as inserted
        `;

  if (row?.inserted) {
    const reasonEn = REASON_LABEL[reason].en;
    const title = `New ${TARGET_LABEL[targetType].en} report: ${reasonEn}`;
    const message = [target.summary, detailText].filter(Boolean).join(" — ").slice(0, 280);
    const link = `/admin/reports?id=${row.id}`;
    await notifyAdmins({ type: "report", title, message, link, actorId: user?.id ?? null }, user?.id);
    const adminEmail = process.env.ADMIN_EMAIL;
    if (adminEmail) {
      await sendEmail({
        to: adminEmail,
        subject: title,
        heading: title,
        body: [
          `What: ${target.summary}`,
          `Reason: ${reasonEn}`,
          detailText ? `Details: ${detailText}` : "",
          cleanUrl ? `Page: ${cleanUrl.startsWith("/") ? site.url + cleanUrl : cleanUrl}` : "",
          `Reported by: ${user ? `${user.fullName || "A member"} (${user.email})` : replyTo ? `A visitor (${replyTo})` : "A visitor (not signed in)"}`,
        ]
          .filter(Boolean)
          .join("\n"),
        cta: { label: "Review the report", url: `${site.url}${link}` },
      });
    }
  }
  return { ok: true, id: row?.id };
}

export type TargetOption = { id: string; title: string; sub: string | null; image: string | null };

/**
 * Finds something to report from the /report page: by title or name, or by a
 * pasted link (/blog/…, /projects/…, /members/…, a comment's #comment-… link).
 */
export async function findReportTargets(type: ReportTarget, query: string): Promise<TargetOption[]> {
  const q = query.trim().slice(0, 200);
  if (!q || type === "site") return [];
  const path = (() => {
    try {
      return new URL(q, site.url);
    } catch {
      return null;
    }
  })();
  const looksLikeLink = /^(https?:\/\/|\/)/.test(q) && path;
  const segs = looksLikeLink ? path.pathname.split("/").filter(Boolean).filter((s) => s !== "bn" && s !== "en") : [];
  const like = `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;

  if (type === "comment") {
    const id = (looksLikeLink ? path.hash : q).match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0];
    if (!id) return [];
    const rows = await sql`
      select c.id, left(c.content, 140) as title, coalesce(nullif(pr.full_name, ''), 'A member') || ' · ' || p.title as sub, pr.avatar_url as image
      from comments c join posts p on p.id = c.post_id left join profiles pr on pr.id = c.user_id
      where c.id = ${id} and c.status = 'visible'
    `;
    return rows as unknown as TargetOption[];
  }
  if (type === "post") {
    const slug = segs[0] === "blog" ? decodeURIComponent(segs[1] ?? "") : null;
    const rows = await sql`
      select id, title, to_char(published_at, 'YYYY-MM-DD') as sub, cover_image_url as image from posts
      where status = 'published' and ${slug ? sql`slug = ${slug}` : sql`(title ilike ${like} or coalesce(title_bn, '') ilike ${like})`}
      order by published_at desc nulls last limit 6
    `;
    return rows as unknown as TargetOption[];
  }
  if (type === "project") {
    const slug = segs[0] === "projects" ? decodeURIComponent(segs[1] ?? "") : null;
    const rows = await sql`
      select p.id, p.title, c.name as sub, p.cover_image_url as image from projects p left join clients c on c.id = p.client_id
      where ${slug ? sql`p.slug = ${slug}` : sql`(p.title ilike ${like} or coalesce(p.title_bn, '') ilike ${like} or coalesce(c.name, '') ilike ${like})`}
      order by p.featured desc, p.updated_at desc limit 6
    `;
    return rows as unknown as TargetOption[];
  }
  const handle = segs[0] === "members" ? decodeURIComponent(segs[1] ?? "").toLowerCase() : null;
  const memberId = handle && /^[0-9a-f-]{36}$/i.test(handle) ? handle : null;
  const byName = handle && !memberId ? handle.replace(/^@/, "") : null;
  const rows = await sql`
    select id, coalesce(nullif(full_name, ''), 'A member') as title, nullif(company, '') as sub, avatar_url as image from profiles
    where not is_banned and ${
      memberId
        ? sql`id = ${memberId}`
        : byName
          ? sql`(username = ${byName} or id = (select user_id from username_redirects where username = ${byName}))`
          : sql`(full_name ilike ${like} or username ilike ${like.replace(/^%@/, "%")})`
    }
    order by full_name limit 6
  `;
  return rows as unknown as TargetOption[];
}

/** Lets a member take back a report the team hasn't looked at yet. */
export async function withdrawReport(id: string): Promise<void> {
  const user = await getSessionUser();
  if (!user || !/^[0-9a-f-]{36}$/i.test(id)) return;
  await sql`delete from reports where id = ${id} and reporter_id = ${user.id} and status = 'open'`;
  revalidatePath("/reports");
  revalidatePath("/admin", "layout");
}
