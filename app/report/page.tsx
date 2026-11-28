import type { Metadata } from "next";
import { Bell, Clock3, ListChecks, LockKeyhole } from "lucide-react";

import Link from "@/app/components/locale-link";
import { PageHero } from "@/app/components/marketing";
import ReportCenter from "@/app/components/report/report-center";
import { findReportTargets, type TargetOption } from "@/app/components/report/actions";
import { getSessionUser } from "@/lib/auth/session";
import { sql } from "@/lib/db";
import { getI18n } from "@/lib/i18n/server";
import { REPORT_TARGETS, type ReportTarget } from "@/lib/report-reasons";
import { pageMeta } from "@/lib/seo";
import { site } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const { L, locale } = await getI18n();
  return {
    ...pageMeta({
      locale,
      og: { title: "Report a problem" },
      path: "/report",
      title: L("Report a problem — Nirdeshona Web", "সমস্যা জানান — নির্দেশনা ওয়েব"),
      description: L(
        "Tell us about a broken page, wrong information, or an article, project, comment or member that breaks the rules.",
        "ভাঙা পেজ, ভুল তথ্য, কিংবা নিয়মবিরুদ্ধ কোনো লেখা, প্রজেক্ট, মন্তব্য বা সদস্যের কথা আমাদের জানান।",
      ),
    }),
    robots: { index: false, follow: true },
  };
}

/** Pre-picks the item when the page is opened as /report?type=post&id=… */
async function initialTarget(type: ReportTarget, id: string | undefined): Promise<TargetOption | null> {
  if (!id || type === "site" || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  if (type === "comment") return (await findReportTargets("comment", id))[0] ?? null;
  const [row] =
    type === "post"
      ? await sql`select id, title, to_char(published_at, 'YYYY-MM-DD') as sub, cover_image_url as image from posts where id = ${id} and status = 'published'`
      : type === "project"
        ? await sql`select p.id, p.title, c.name as sub, p.cover_image_url as image from projects p left join clients c on c.id = p.client_id where p.id = ${id}`
        : await sql`select id, coalesce(nullif(full_name, ''), 'A member') as title, nullif(company, '') as sub, avatar_url as image from profiles where id = ${id} and not is_banned`;
  return (row as TargetOption | undefined) ?? null;
}

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ type?: string; id?: string; from?: string }> }) {
  const params = await searchParams;
  const { L } = await getI18n();
  const user = await getSessionUser().catch(() => null);
  const type = (REPORT_TARGETS as readonly string[]).includes(params.type ?? "") ? (params.type as ReportTarget) : null;
  const from = params.from && /^\/[^/\\]/.test(params.from) ? `${site.url}${params.from.slice(0, 400)}` : "";
  const picked = type ? await initialTarget(type, params.id).catch(() => null) : null;
  const openCount = user
    ? Number((await sql`select count(*)::int as n from reports where reporter_id = ${user.id} and status = 'open'`)[0]?.n ?? 0)
    : 0;

  const steps = [
    { icon: ListChecks, title: L("Pick what's wrong", "কী সমস্যা বেছে নিন"), text: L("A page, an article, a project, a comment or a member.", "কোনো পেজ, লেখা, প্রজেক্ট, মন্তব্য বা সদস্য।") },
    { icon: Clock3, title: L("We review it", "আমরা দেখি"), text: L("Usually within two working days.", "সাধারণত দুই কর্মদিবসের মধ্যে।") },
    { icon: Bell, title: L("You hear back", "আপনাকে জানাই"), text: L("A notification when it's handled, or an email if you left one.", "ব্যবস্থা নিলে নোটিফিকেশন, বা ইমেইল দিলে ইমেইলে।") },
  ];

  return (
    <>
      <PageHero
        title={L("Report a problem", "সমস্যা জানান")}
        description={L(
          "Something broken, wrong or against the rules? Tell us — every report is read by the team.",
          "কিছু কাজ করছে না, ভুল তথ্য, বা নিয়মবিরুদ্ধ কিছু চোখে পড়েছে? জানান — প্রতিটি রিপোর্ট আমাদের টিম পড়ে।",
        )}
        breadcrumbs={[{ label: L("Report a problem", "সমস্যা জানান") }]}
      />

      <section className="mx-auto grid max-w-6xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:px-8 lg:py-14">
        <ReportCenter initialType={type} initialTarget={picked} signedIn={Boolean(user)} fromUrl={from} />

        <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
          {user && (
            <Link
              href="/reports"
              className="flex items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white px-4 py-3.5 text-sm transition hover:border-neutral-300"
            >
              <span>
                <span className="block font-semibold text-neutral-950">{L("My reports", "আমার রিপোর্ট")}</span>
                <span className="text-neutral-500">
                  {openCount > 0 ? L(`${openCount} waiting for review`, `${openCount}টি দেখার অপেক্ষায়`) : L("See what happened to them", "কী ব্যবস্থা হলো দেখুন")}
                </span>
              </span>
              <span aria-hidden className="text-neutral-400">›</span>
            </Link>
          )}

          <div className="rounded-2xl border border-neutral-200 bg-neutral-50/60 p-5">
            <h2 className="text-sm font-semibold text-neutral-950">{L("How it works", "কীভাবে কাজ করে")}</h2>
            <ol className="mt-4 flex flex-col gap-4">
              {steps.map((s) => (
                <li key={s.title} className="flex gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-neutral-700 ring-1 ring-neutral-200">
                    <s.icon className="h-4 w-4" aria-hidden />
                  </span>
                  <span className="text-sm">
                    <span className="block font-medium text-neutral-900">{s.title}</span>
                    <span className="text-neutral-500">{s.text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>

          <div className="flex gap-3 rounded-2xl border border-neutral-200 p-5 text-sm">
            <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" aria-hidden />
            <p className="text-neutral-600">
              {L(
                "Reports are private. The person you report never sees who reported them.",
                "রিপোর্ট গোপন থাকে। যাঁকে রিপোর্ট করছেন তিনি কখনো জানবেন না কে করেছে।",
              )}
            </p>
          </div>

          <p className="px-1 text-sm text-neutral-500">
            {L("Need help with your own project instead?", "নিজের প্রজেক্ট নিয়ে সাহায্য দরকার?")}{" "}
            <Link href="/contact" className="font-medium text-neutral-900 underline-offset-2 hover:underline">
              {L("Contact us", "যোগাযোগ করুন")}
            </Link>
          </p>
        </aside>
      </section>
    </>
  );
}
