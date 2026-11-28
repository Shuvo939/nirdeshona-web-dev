"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Flag, X } from "lucide-react";

import Link from "@/app/components/locale-link";
import Portal, { useScrollLock, useVisibleHeight } from "@/app/components/ui/portal";
import { useI18n } from "@/lib/i18n/client";
import type { ReportTarget } from "@/lib/report-reasons";

import ReportForm from "./report-form";

const TITLES: Record<ReportTarget, [string, string]> = {
  post: ["Report this article", "লেখাটি রিপোর্ট করুন"],
  comment: ["Report comment", "মন্তব্য রিপোর্ট করুন"],
  project: ["Report a problem with this project", "প্রজেক্টে সমস্যা জানান"],
  user: ["Report member", "সদস্যকে রিপোর্ট করুন"],
  site: ["Report a problem", "সমস্যা জানান"],
};

/**
 * One report dialog for every kind of thing. "Something else" opens a text
 * box for the actual problem. Website reports work signed out (with the
 * captcha); everything else asks to log in first.
 */
export default function ReportDialog({
  target,
  targetId = null,
  onClose,
  onDone,
}: {
  target: ReportTarget;
  targetId?: string | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const { L } = useI18n();
  const [done, setDone] = useState(false);

  useScrollLock();
  const visibleHeight = useVisibleHeight();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && (done ? onDone() : onClose());
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [done, onClose, onDone]);

  const [titleEn, titleBn] = TITLES[target];

  return (
    <Portal>
      <div
        className="fixed inset-x-0 top-0 z-[140] flex h-[100dvh] items-end justify-center bg-scrim/45 backdrop-blur-sm sm:items-center sm:p-4"
        style={visibleHeight ? { height: visibleHeight } : undefined}
        onClick={done ? onDone : onClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-title"
          onClick={(e) => e.stopPropagation()}
          className="flex max-h-[92%] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-w-md sm:rounded-3xl"
        >
          <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-neutral-200 sm:hidden" aria-hidden />
          <div className="flex items-start gap-3 px-5 pb-3 pt-4 sm:px-6 sm:pt-6">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-red-50 text-red-600">
              <Flag className="h-5 w-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="report-title" className="text-lg font-semibold text-neutral-950">
                {L(titleEn, titleBn)}
              </h2>
              <p className="mt-0.5 text-sm text-neutral-500">
                {target === "site"
                  ? L("Tell us what's wrong; the team will look into it.", "কী সমস্যা হচ্ছে জানান; টিম দেখে নেবে।")
                  : L("Your report is private. Only our team sees who sent it.", "আপনার রিপোর্ট গোপন থাকবে। কে পাঠিয়েছে শুধু আমাদের টিম দেখবে।")}
              </p>
            </div>
            <button
              type="button"
              onClick={done ? onDone : onClose}
              aria-label={L("Close", "বন্ধ করুন")}
              className="-mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {done ? (
            <div className="flex flex-col items-center px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-6 w-6" aria-hidden />
              </span>
              <p className="mt-3 font-semibold text-neutral-950">{L("Thanks — your report is in", "ধন্যবাদ — রিপোর্টটি পেয়েছি")}</p>
              <p className="mt-1 max-w-xs text-sm text-neutral-500">
                {L("Our team will review it. You'll get a notification when it's handled.", "আমাদের টিম এটি দেখবে। ব্যবস্থা নেওয়া হলে নোটিফিকেশন পাবেন।")}
              </p>
              <div className="mt-5 flex w-full gap-2 sm:w-auto">
                <Link href="/reports" onClick={onDone} className="flex h-10 flex-1 items-center justify-center rounded-xl border border-neutral-200 px-4 text-sm font-medium hover:bg-neutral-50 sm:flex-none">
                  {L("My reports", "আমার রিপোর্ট")}
                </Link>
                <button type="button" onClick={onDone} className="h-10 flex-1 rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white hover:bg-neutral-800 sm:flex-none">
                  {L("Done", "ঠিক আছে")}
                </button>
              </div>
            </div>
          ) : (
            <ReportForm target={target} targetId={targetId} onCancel={onClose} onDone={() => setDone(true)} />
          )}
        </div>
      </div>
    </Portal>
  );
}
