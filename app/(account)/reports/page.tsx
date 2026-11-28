import type { Metadata } from "next";
import { CheckCircle2, CircleDot, Flag, MinusCircle, Plus } from "lucide-react";

import AccountHeader from "@/app/components/account-header";
import ConfirmButton from "@/app/components/confirm-button";
import Link from "@/app/components/locale-link";
import { withdrawReport } from "@/app/components/report/actions";
import { requireUser } from "@/lib/auth/session";
import { getI18n, msg } from "@/lib/i18n/server";
import { REASON_LABEL, TARGET_LABEL } from "@/lib/report-reasons";
import { getMyReports, type MyReport } from "@/lib/reports";

export async function generateMetadata(): Promise<Metadata> {
  return { title: await msg("My reports — Nirdeshona Web", "আমার রিপোর্ট — নির্দেশনা ওয়েব"), robots: { index: false } };
}

const STATUS: Record<MyReport["status"], { icon: typeof CircleDot; en: string; bn: string; tone: string }> = {
  open: { icon: CircleDot, en: "Waiting for review", bn: "দেখার অপেক্ষায়", tone: "bg-amber-50 text-amber-800 ring-amber-200" },
  resolved: { icon: CheckCircle2, en: "Action taken", bn: "ব্যবস্থা নেওয়া হয়েছে", tone: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  dismissed: { icon: MinusCircle, en: "Reviewed — no action", bn: "দেখা হয়েছে — ব্যবস্থার দরকার নেই", tone: "bg-neutral-100 text-neutral-700 ring-neutral-200" },
};

export default async function MyReportsPage() {
  const { L, locale, date, stat } = await getI18n();
  const user = await requireUser("/reports");
  const reports = await getMyReports(user.id);
  const open = reports.filter((r) => r.status === "open").length;

  return (
    <div className="flex flex-col gap-8 px-4 py-8 sm:px-6 lg:px-0">
      <AccountHeader
        title={L("My reports", "আমার রিপোর্ট")}
        description={
          reports.length
            ? L(`${stat(reports.length)} sent · ${stat(open)} waiting for review`, `মোট ${stat(reports.length)}টি · ${stat(open)}টি দেখার অপেক্ষায়`)
            : L("Problems you report show up here with what the team did about them.", "আপনার পাঠানো রিপোর্ট আর টিম কী ব্যবস্থা নিল — এখানে দেখবেন।")
        }
        crumbs={[{ label: L("My reports", "আমার রিপোর্ট") }]}
        actions={
          <Link href="/report" className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-neutral-950 px-4 text-sm font-semibold text-white hover:bg-neutral-800">
            <Plus className="h-4 w-4" aria-hidden />
            {L("New report", "নতুন রিপোর্ট")}
          </Link>
        }
      />

      {reports.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-neutral-300 px-6 py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-neutral-100 text-neutral-500">
            <Flag className="h-5 w-5" aria-hidden />
          </span>
          <p className="mt-4 font-semibold text-neutral-950">{L("No reports yet", "এখনো কোনো রিপোর্ট নেই")}</p>
          <p className="mt-1 max-w-sm text-sm text-neutral-500">
            {L("Seen a broken page or something that breaks the rules? Let us know.", "কোনো পেজ কাজ করছে না, বা নিয়মবিরুদ্ধ কিছু চোখে পড়েছে? আমাদের জানান।")}
          </p>
          <Link href="/report" className="mt-5 inline-flex h-10 items-center rounded-xl border border-neutral-200 px-4 text-sm font-medium hover:bg-neutral-50">
            {L("Report a problem", "সমস্যা জানান")}
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {reports.map((r) => {
            const s = STATUS[r.status];
            const what = locale === "bn" ? TARGET_LABEL[r.target_type].bn : TARGET_LABEL[r.target_type].en;
            const title = r.target_type === "site" ? r.page_url ?? L("The website", "ওয়েবসাইট") : r.target_title ?? L("No longer available", "আর পাওয়া যাচ্ছে না");
            return (
              <li key={r.id} className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold ring-1 ring-inset ${s.tone}`}>
                    <s.icon className="h-3.5 w-3.5" aria-hidden />
                    {L(s.en, s.bn)}
                  </span>
                  <span className="inline-block rounded-full bg-neutral-100 px-2.5 py-1 font-medium text-neutral-700 first-letter:uppercase">{what}</span>
                  <span className="text-neutral-500">{date(r.created_at)}</span>
                </div>

                <p className="mt-3 break-words text-sm font-semibold text-neutral-950">
                  {r.target_link ? (
                    <Link href={r.target_link} className="hover:underline">
                      {title}
                    </Link>
                  ) : (
                    title
                  )}
                </p>
                <p className="mt-1 text-sm text-neutral-600">
                  {locale === "bn" ? REASON_LABEL[r.reason].bn : REASON_LABEL[r.reason].en}
                  {r.details ? ` — ${r.details}` : ""}
                </p>

                {r.status !== "open" && (
                  <div className="mt-3 rounded-xl bg-neutral-50 px-3.5 py-2.5 text-sm text-neutral-700">
                    <span className="font-medium text-neutral-900">{L("From the team: ", "টিমের উত্তর: ")}</span>
                    {r.admin_note ??
                      (r.status === "resolved"
                        ? L("Thanks — we've taken action.", "ধন্যবাদ — আমরা ব্যবস্থা নিয়েছি।")
                        : L("We looked into it and found nothing that breaks our rules.", "আমরা বিষয়টি দেখেছি, নিয়মবিরুদ্ধ কিছু পাইনি।"))}
                    {r.resolved_at && <span className="ml-1 text-neutral-500">· {date(r.resolved_at)}</span>}
                  </div>
                )}

                {r.status === "open" && (
                  <div className="mt-3 flex justify-end">
                    <ConfirmButton
                      action={withdrawReport.bind(null, r.id)}
                      title={L("Withdraw this report?", "রিপোর্টটি ফিরিয়ে নেবেন?")}
                      description={L("The team won't review it. You can report again any time.", "টিম আর এটি দেখবে না। চাইলে যেকোনো সময় আবার রিপোর্ট করতে পারবেন।")}
                      confirmLabel={L("Withdraw", "ফিরিয়ে নিন")}
                      tone="neutral"
                      className="text-sm font-medium text-neutral-500 hover:text-neutral-900"
                    >
                      {L("Withdraw", "ফিরিয়ে নিন")}
                    </ConfirmButton>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
