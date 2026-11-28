"use client";

import { useEffect, useState, useTransition } from "react";
import { AppWindow, CheckCircle2, FileText, FolderKanban, Loader2, MessageSquare, Search, UserRound, X, type LucideIcon } from "lucide-react";

import LoginLink from "@/app/components/auth/login-link";
import Link from "@/app/components/locale-link";
import { useI18n } from "@/lib/i18n/client";
import type { ReportTarget } from "@/lib/report-reasons";

import { findReportTargets, type TargetOption } from "./actions";
import ReportForm from "./report-form";

const KINDS: { type: ReportTarget; icon: LucideIcon; en: [string, string]; bn: [string, string] }[] = [
  { type: "site", icon: AppWindow, en: ["Website problem", "A page is broken, slow or shows wrong info"], bn: ["ওয়েবসাইটের সমস্যা", "কোনো পেজ কাজ করছে না, ধীর বা ভুল তথ্য দেখাচ্ছে"] },
  { type: "post", icon: FileText, en: ["An article", "Wrong, copied or harmful content"], bn: ["একটি লেখা", "ভুল, নকল বা ক্ষতিকর বিষয়বস্তু"] },
  { type: "project", icon: FolderKanban, en: ["A project", "Wrong details or a broken link"], bn: ["একটি প্রজেক্ট", "ভুল তথ্য বা কাজ না করা লিংক"] },
  { type: "comment", icon: MessageSquare, en: ["A comment", "Spam, abuse or private info"], bn: ["একটি মন্তব্য", "স্প্যাম, গালাগাল বা ব্যক্তিগত তথ্য"] },
  { type: "user", icon: UserRound, en: ["A member", "Fake account, spam or harassment"], bn: ["একজন সদস্য", "ভুয়া অ্যাকাউন্ট, স্প্যাম বা হয়রানি"] },
];

const SEARCH_HINT: Record<Exclude<ReportTarget, "site">, [string, string]> = {
  post: ["Search by title or paste the article link", "শিরোনাম লিখে খুঁজুন বা লেখার লিংক দিন"],
  project: ["Search by project or client name, or paste the link", "প্রজেক্ট বা ক্লায়েন্টের নাম লিখুন, বা লিংক দিন"],
  user: ["Search by name or paste the profile link", "নাম লিখে খুঁজুন বা প্রোফাইলের লিংক দিন"],
  comment: ["Paste the comment's link (⋯ → Copy link)", "মন্তব্যের লিংক দিন (⋯ → লিংক কপি)"],
};

/**
 * The /report page: choose what kind of thing is wrong, find the exact item
 * (search or pasted link), then the shared report form.
 */
export default function ReportCenter({
  initialType,
  initialTarget,
  signedIn,
  fromUrl,
}: {
  initialType: ReportTarget | null;
  initialTarget: TargetOption | null;
  signedIn: boolean;
  /** The page the person came from, to prefill website reports. */
  fromUrl: string;
}) {
  const { L, locale } = useI18n();
  const [type, setType] = useState<ReportTarget | null>(initialType);
  const [target, setTarget] = useState<TargetOption | null>(initialTarget);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<TargetOption[] | null>(null);
  const [searching, startSearch] = useTransition();
  const [doneId, setDoneId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (!type || type === "site" || target) return;
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      return;
    }
    const t = setTimeout(() => {
      startSearch(async () => {
        setResults(await findReportTargets(type, q).catch(() => []));
      });
    }, 250);
    return () => clearTimeout(t);
  }, [type, query, target]);

  function choose(next: ReportTarget) {
    setType(next);
    setTarget(null);
    setQuery("");
    setResults(null);
    const url = new URL(window.location.href);
    url.searchParams.set("type", next);
    url.searchParams.delete("id");
    window.history.replaceState(null, "", url);
  }

  if (doneId !== undefined) {
    return (
      <div className="flex flex-col items-center rounded-3xl border border-neutral-200 bg-white px-6 py-12 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
          <CheckCircle2 className="h-7 w-7" aria-hidden />
        </span>
        <h2 className="mt-4 text-xl font-semibold text-neutral-950">{L("Thanks — your report is in", "ধন্যবাদ — রিপোর্টটি পেয়েছি")}</h2>
        <p className="mt-2 max-w-md text-sm leading-6 text-neutral-600">
          {signedIn
            ? L("Our team will review it. You'll get a notification when it's handled.", "আমাদের টিম এটি দেখবে। ব্যবস্থা নেওয়া হলে নোটিফিকেশন পাবেন।")
            : L("Our team will review it. If you left your email, we'll write back.", "আমাদের টিম এটি দেখবে। ইমেইল দিয়ে থাকলে আমরা উত্তর দেব।")}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {signedIn && (
            <Link href="/reports" className="inline-flex h-10 items-center rounded-xl border border-neutral-200 px-4 text-sm font-medium hover:bg-neutral-50">
              {L("My reports", "আমার রিপোর্ট")}
            </Link>
          )}
          <button
            type="button"
            onClick={() => {
              setDoneId(undefined);
              setType(null);
              setTarget(null);
            }}
            className="inline-flex h-10 items-center rounded-xl bg-neutral-950 px-4 text-sm font-semibold text-white hover:bg-neutral-800"
          >
            {L("Report something else", "আরেকটি রিপোর্ট করুন")}
          </button>
        </div>
      </div>
    );
  }

  const needsAccount = type && type !== "site" && !signedIn;

  return (
    <div className="flex min-w-0 flex-col gap-8">
      <fieldset>
        <legend className="text-base font-semibold text-neutral-950">{L("What do you want to report?", "কী নিয়ে রিপোর্ট করবেন?")}</legend>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {KINDS.map((k) => {
            const [title, hint] = locale === "bn" ? k.bn : k.en;
            const active = type === k.type;
            return (
              <button
                key={k.type}
                type="button"
                onClick={() => choose(k.type)}
                aria-pressed={active}
                className={`flex items-start gap-3 rounded-2xl border px-4 py-3.5 text-left transition ${
                  active ? "border-neutral-950 bg-neutral-950 text-white" : "border-neutral-200 bg-white hover:border-neutral-300"
                } ${k.type === "site" ? "sm:col-span-2" : ""}`}
              >
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${active ? "bg-white/10" : "bg-neutral-100 text-neutral-700"}`}>
                  <k.icon className="h-[18px] w-[18px]" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{title}</span>
                  <span className={`block text-sm ${active ? "text-white/70" : "text-neutral-500"}`}>{hint}</span>
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {needsAccount && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm text-amber-900">
          {L("Log in to report an article, project, comment or member — it keeps reports honest.", "লেখা, প্রজেক্ট, মন্তব্য বা সদস্য রিপোর্ট করতে লগইন করুন — এতে রিপোর্টগুলো নির্ভরযোগ্য থাকে।")}{" "}
          <LoginLink className="font-semibold underline underline-offset-2">{L("Log in", "লগইন করুন")}</LoginLink>
        </div>
      )}

      {type && type !== "site" && !needsAccount && (
        <div>
          <span className="block text-base font-semibold text-neutral-950">
            {type === "comment" ? L("Which comment?", "কোন মন্তব্য?") : type === "user" ? L("Who?", "কে?") : L("Which one?", "কোনটি?")}
          </span>
          {target ? (
            <div className="mt-3 flex items-center gap-3 rounded-2xl border border-neutral-950 bg-white p-3">
              <TargetThumb option={target} type={type} />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 block text-sm font-semibold text-neutral-950">{target.title}</span>
                <Sub text={target.sub} />
              </span>
              <button
                type="button"
                onClick={() => {
                  setTarget(null);
                  setQuery("");
                }}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100"
                aria-label={L("Choose another", "অন্যটি বেছে নিন")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="mt-3">
              <label className="relative block">
                <span className="sr-only">{L(...SEARCH_HINT[type])}</span>
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" aria-hidden />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={L(...SEARCH_HINT[type])}
                  className="h-11 w-full rounded-xl border border-neutral-200 bg-white pl-10 pr-10 text-sm outline-none transition focus:border-neutral-950 focus:ring-2 focus:ring-neutral-950/10"
                />
                {searching && <Loader2 className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-neutral-400" />}
              </label>
              {results && (
                <ul className="mt-2 flex flex-col gap-1.5">
                  {results.length === 0 ? (
                    <li className="rounded-xl bg-neutral-50 px-4 py-3 text-sm text-neutral-500">
                      {type === "comment"
                        ? L("No comment found. Open the comment's ⋯ menu, copy its link and paste it here.", "মন্তব্য পাওয়া যায়নি। মন্তব্যের ⋯ মেনু থেকে লিংক কপি করে এখানে দিন।")
                        : L("Nothing found. Try another word or paste the link.", "কিছু পাওয়া যায়নি। অন্য শব্দ লিখুন বা লিংক দিন।")}
                    </li>
                  ) : (
                    results.map((r) => (
                      <li key={r.id}>
                        <button
                          type="button"
                          onClick={() => setTarget(r)}
                          className="flex w-full items-center gap-3 rounded-xl border border-neutral-200 bg-white p-2.5 text-left transition hover:border-neutral-400"
                        >
                          <TargetThumb option={r} type={type} />
                          <span className="min-w-0 flex-1">
                            <span className="line-clamp-1 block text-sm font-medium text-neutral-900">{r.title}</span>
                            <Sub text={r.sub} />
                          </span>
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {type && !needsAccount && (type === "site" || target) && (
        <div className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6">
          <ReportForm
            key={`${type}-${target?.id ?? ""}`}
            target={type}
            targetId={target?.id ?? null}
            variant="page"
            signedIn={signedIn}
            showPageUrl={type === "site"}
            defaultPageUrl={fromUrl}
            onDone={({ id }) => {
              setDoneId(id);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        </div>
      )}
    </div>
  );
}

/** Article dates come as YYYY-MM-DD; show them the way the rest of the site does. */
function Sub({ text }: { text: string | null }) {
  const { date } = useI18n();
  if (!text) return null;
  return <span className="block truncate text-xs text-neutral-500">{/^\d{4}-\d{2}-\d{2}$/.test(text) ? date(text, { day: "numeric", month: "long", year: "numeric" }) : text}</span>;
}

function TargetThumb({ option, type }: { option: TargetOption; type: ReportTarget }) {
  const round = type === "user" || type === "comment";
  if (option.image) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={option.image} alt="" className={`h-11 w-11 shrink-0 object-cover ${round ? "rounded-full" : "rounded-lg"}`} />;
  }
  return (
    <span className={`flex h-11 w-11 shrink-0 items-center justify-center bg-neutral-100 text-sm font-semibold text-neutral-500 ${round ? "rounded-full" : "rounded-lg"}`}>
      {option.title.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}
