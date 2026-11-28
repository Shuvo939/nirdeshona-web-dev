"use client";

import { useEffect, useRef, useState } from "react";
import { Flag, Loader2, X } from "lucide-react";

import { useLoginPrompt } from "@/app/components/auth/auth-context";
import Captcha, { type CaptchaValue } from "@/app/components/captcha";
import Portal, { useScrollLock, useVisibleHeight } from "@/app/components/ui/portal";
import { useI18n } from "@/lib/i18n/client";
import { DETAILS_MAX, DETAILS_MIN, REASON_LABEL, REASONS_FOR, type ReportReason, type ReportTarget } from "@/lib/report-reasons";

import { submitReport } from "./actions";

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
  const { L, locale, tm, num } = useI18n();
  const openLogin = useLoginPrompt();
  const reasons = REASONS_FOR[target];
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [challenge, setChallenge] = useState<{ token: string; image: string } | null>(null);
  const [captcha, setCaptcha] = useState<CaptchaValue>({ token: "", answer: "" });
  const [captchaKey, setCaptchaKey] = useState(0);
  const detailsRef = useRef<HTMLTextAreaElement>(null);
  const needsCaptcha = target === "site";

  useScrollLock();
  const visibleHeight = useVisibleHeight();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  useEffect(() => {
    if (!needsCaptcha) return;
    fetch("/api/captcha", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => c && setChallenge(c))
      .catch(() => undefined);
  }, [needsCaptcha]);

  useEffect(() => {
    if (reason === "other") detailsRef.current?.focus();
  }, [reason]);

  const other = reason === "other";
  const tooShort = other && details.trim().length < DETAILS_MIN;
  const canSend = Boolean(reason) && !tooShort && !busy && (!needsCaptcha || Boolean(captcha.answer));

  async function send() {
    if (!reason) return setError(L("Choose a reason.", "একটি কারণ বেছে নিন।"));
    if (tooShort) return setError(L("Please describe the problem in a few words.", "সমস্যাটি কয়েক কথায় লিখুন।"));
    setBusy(true);
    setError(null);
    const res = await submitReport({
      targetType: target,
      targetId,
      reason,
      details: other ? details.trim() : "",
      pageUrl: window.location.pathname + window.location.search,
      ...(needsCaptcha ? { captchaToken: captcha.token, captchaAnswer: captcha.answer } : {}),
    }).catch(() => ({ ok: false as const, error: L("Couldn't send the report. Please try again.", "রিপোর্ট পাঠানো যায়নি। আবার চেষ্টা করুন।") }));
    setBusy(false);
    if (res.ok) return onDone();
    if ("needLogin" in res && res.needLogin) {
      onClose();
      openLogin({ reason: L("Log in to report this.", "রিপোর্ট করতে লগইন করুন।") });
      return;
    }
    if (needsCaptcha) setCaptchaKey((k) => k + 1);
    setError(tm(res.error) ?? res.error);
  }

  const [titleEn, titleBn] = TITLES[target];

  return (
    <Portal>
      <div
        className="fixed inset-x-0 top-0 z-[140] flex h-[100dvh] items-end justify-center bg-scrim/45 backdrop-blur-sm sm:items-center sm:p-4"
        style={visibleHeight ? { height: visibleHeight } : undefined}
        onClick={() => !busy && onClose()}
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
              onClick={onClose}
              disabled={busy}
              aria-label={L("Close", "বন্ধ করুন")}
              className="-mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-2 sm:px-6">
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-neutral-800">{L("What's the problem?", "সমস্যাটা কী?")}</legend>
              <div className="flex flex-col gap-1.5">
                {reasons.map((r) => (
                  <label
                    key={r}
                    className="flex cursor-pointer items-center gap-3 rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm text-neutral-800 transition hover:border-neutral-300 has-[:checked]:border-neutral-950 has-[:checked]:bg-neutral-50"
                  >
                    <input type="radio" name="report-reason" checked={reason === r} onChange={() => setReason(r)} className="accent-neutral-950" />
                    {locale === "bn" ? REASON_LABEL[r].bn : REASON_LABEL[r].en}
                  </label>
                ))}
              </div>
            </fieldset>

            {other && (
              <label className="mt-3 block">
                <span className="mb-1.5 block text-sm font-medium text-neutral-800">{L("Describe the problem", "সমস্যাটি লিখুন")}</span>
                <textarea
                  ref={detailsRef}
                  value={details}
                  onChange={(e) => setDetails(e.target.value.slice(0, DETAILS_MAX))}
                  rows={4}
                  maxLength={DETAILS_MAX}
                  placeholder={L("What's wrong? Add anything that helps us find it.", "কী ভুল হয়েছে? খুঁজে পেতে সাহায্য করে এমন যেকোনো তথ্য দিন।")}
                  className="w-full resize-y rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm leading-6 text-neutral-900 outline-none transition focus:border-neutral-950 focus:ring-2 focus:ring-neutral-950/10"
                />
                <span className="mt-1 flex justify-between text-xs text-neutral-400">
                  <span>{tooShort ? L(`At least ${DETAILS_MIN} characters`, `কমপক্ষে ${num(DETAILS_MIN)} অক্ষর`) : ""}</span>
                  <span>
                    {details.length}/{DETAILS_MAX}
                  </span>
                </span>
              </label>
            )}

            {needsCaptcha && (
              <div className="mt-4">
                <span className="mb-1.5 block text-sm font-medium text-neutral-800">{L("Security check — add the numbers", "নিরাপত্তা যাচাই — যোগফল লিখুন")}</span>
                {challenge ? (
                  <Captcha initial={challenge} refreshKey={captchaKey} onChange={setCaptcha} name="report-captcha" />
                ) : (
                  <span className="block h-12 animate-pulse rounded-xl bg-neutral-100" />
                )}
              </div>
            )}

            {error && (
              <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {error}
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-neutral-100 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:pb-5">
            <button type="button" onClick={onClose} disabled={busy} className="h-10 rounded-xl border border-neutral-200 px-4 text-sm font-medium hover:bg-neutral-50">
              {L("Cancel", "বাতিল")}
            </button>
            <button
              type="button"
              disabled={!canSend}
              onClick={send}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-neutral-950 px-4 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {L("Send report", "রিপোর্ট পাঠান")}
            </button>
          </div>
        </div>
      </div>
    </Portal>
  );
}
