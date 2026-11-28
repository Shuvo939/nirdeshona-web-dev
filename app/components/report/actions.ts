"use server";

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

type Result = { ok: true } | { ok: false; error: string; needLogin?: boolean; captcha?: boolean };

const Schema = z.object({
  targetType: z.enum(REPORT_TARGETS),
  targetId: z.guid().nullable(),
  reason: z.string(),
  details: z.string().trim().max(DETAILS_MAX).optional().default(""),
  pageUrl: z.string().trim().max(500).optional().default(""),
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

  const cleanUrl = pageUrl.startsWith("/") || pageUrl.startsWith(site.url) ? pageUrl.slice(0, 500) : null;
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
          values (${targetType}, ${targetType === "site" ? null : targetId}, ${cleanUrl}, ${reason}, ${detailText}, ${user?.id ?? null}, ${user?.email ?? null})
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
          `Reported by: ${user ? `${user.fullName || "A member"} (${user.email})` : "A visitor (not signed in)"}`,
        ]
          .filter(Boolean)
          .join("\n"),
        cta: { label: "Review the report", url: `${site.url}${link}` },
      });
    }
  }
  return { ok: true };
}
