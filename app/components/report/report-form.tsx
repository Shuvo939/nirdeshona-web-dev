"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";

import { useLoginPrompt } from "@/app/components/auth/auth-context";
import Captcha, { type CaptchaValue } from "@/app/components/captcha";
import { useI18n } from "@/lib/i18n/client";
import { DETAILS_MAX, DETAILS_MIN, REASON_LABEL, REASONS_FOR, type ReportReason, type ReportTarget } from "@/lib/report-reasons";

import { submitReport } from "./actions";

const input =
  "w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-neutral-900 outline-none transition focus:border-neutral-950 focus:ring-2 focus:ring-neutral-950/10";

/**
 * The report form used by both the quick dialog and the /report page:
 * reason, a text box (required for "Something else", optional otherwise),
 * and for website problems the page address, a reply email for visitors and the captcha.
 */
export default function ReportForm({
  target,
  targetId = null,
  variant = "dialog",
  signedIn = true,
  defaultPageUrl,
  showPageUrl = false,
  onCancel,
  onDone,
  before,
}: {
  target: ReportTarget;
  targetId?: string | null;
  variant?: "dialog" | "page";
  /** Visitors get an optional email field on website reports. */
  signedIn?: boolean;
  defaultPageUrl?: string;
  showPageUrl?: boolean;
  onCancel?: () => void;
  onDone: (info: { id: string | null }) => void;
  /** Extra content above the reasons (the /report page puts the picked item here). */
  before?: ReactNode;
}) {
  const { L, locale, tm, num } = useI18n();
  const openLogin = useLoginPrompt();
  const reasons = REASONS_FOR[target];
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [pageUrl, setPageUrl] = useState(defaultPageUrl ?? "");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [challenge, setChallenge] = useState<{ token: string; image: string } | null>(null);
  const [captcha, setCaptcha] = useState<CaptchaValue>({ token: "", answer: "" });
  const [captchaKey, setCaptchaKey] = useState(0);
  const detailsRef = useRef<HTMLTextAreaElement>(null);
  const needsCaptcha = target === "site";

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
  const canSend = Boolean(reason) && !tooShort && !busy && (target === "site" || Boolean(targetId)) && (!needsCaptcha || Boolean(captcha.answer));

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    if (!reason) return setError(L("Choose a reason.", "একটি কারণ বেছে নিন।"));
    if (tooShort) return setError(L("Please describe the problem in a few words.", "সমস্যাটি কয়েক কথায় লিখুন।"));
    setBusy(true);
    setError(null);
    const res = await submitReport({
      targetType: target,
      targetId: target === "site" ? null : targetId,
      reason,
      details: details.trim(),
      pageUrl: showPageUrl ? pageUrl.trim() : window.location.pathname + window.location.search,
      contactEmail: !signedIn && target === "site" ? email.trim() : "",
      ...(needsCaptcha ? { captchaToken: captcha.token, captchaAnswer: captcha.answer } : {}),
    }).catch(() => ({ ok: false as const, error: L("Couldn't send the report. Please try again.", "রিপোর্ট পাঠানো যায়নি। আবার চেষ্টা করুন।") }));
    setBusy(false);
    if (res.ok) return onDone({ id: res.id ?? null });
    if ("needLogin" in res && res.needLogin) {
      onCancel?.();
      openLogin({ reason: L("Log in to report this.", "রিপোর্ট করতে লগইন করুন।") });
      return;
    }
    if (needsCaptcha) setCaptchaKey((k) => k + 1);
    setError(tm(res.error) ?? res.error);
  }

  const page = variant === "page";

  return (
    <form onSubmit={send} className={page ? "flex flex-col gap-6" : "flex min-h-0 flex-1 flex-col"} noValidate>
      <div className={page ? "flex flex-col gap-6" : "min-h-0 flex-1 overflow-y-auto px-5 pb-2 sm:px-6"}>
        {before}

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-neutral-800">{L("What's the problem?", "সমস্যাটা কী?")}</legend>
          <div className={page ? "grid gap-2 sm:grid-cols-2" : "flex flex-col gap-1.5"}>
            {reasons.map((r) => (
              <label
                key={r}
                className="flex cursor-pointer items-center gap-3 rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-neutral-800 transition hover:border-neutral-300 has-[:checked]:border-neutral-950 has-[:checked]:bg-neutral-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-neutral-950/20"
              >
                <input type="radio" name={`report-reason-${variant}`} checked={reason === r} onChange={() => setReason(r)} className="accent-neutral-950" />
                {locale === "bn" ? REASON_LABEL[r].bn : REASON_LABEL[r].en}
              </label>
            ))}
          </div>
        </fieldset>

        {reason && (
          <label className={page ? "block" : "mt-3 block"}>
            <span className="mb-1.5 block text-sm font-medium text-neutral-800">
              {other ? L("Describe the problem", "সমস্যাটি লিখুন") : L("Anything else we should know? (optional)", "আর কিছু জানাতে চান? (ঐচ্ছিক)")}
            </span>
            <textarea
              ref={detailsRef}
              value={details}
              onChange={(e) => setDetails(e.target.value.slice(0, DETAILS_MAX))}
              rows={other ? 4 : 3}
              maxLength={DETAILS_MAX}
              placeholder={L("What's wrong? Add anything that helps us find it.", "কী ভুল হয়েছে? খুঁজে পেতে সাহায্য করে এমন যেকোনো তথ্য দিন।")}
              className={`${input} resize-y leading-6`}
            />
            <span className="mt-1 flex justify-between text-xs text-neutral-400">
              <span>{tooShort ? L(`At least ${DETAILS_MIN} characters`, `কমপক্ষে ${num(DETAILS_MIN)} অক্ষর`) : ""}</span>
              <span>
                {details.length}/{DETAILS_MAX}
              </span>
            </span>
          </label>
        )}

        {showPageUrl && target === "site" && (
          <label className={page ? "block" : "mt-3 block"}>
            <span className="mb-1.5 block text-sm font-medium text-neutral-800">{L("Which page? (optional)", "কোন পেজে? (ঐচ্ছিক)")}</span>
            <input value={pageUrl} onChange={(e) => setPageUrl(e.target.value.slice(0, 500))} placeholder="https://web.nirdeshona.com/…" inputMode="url" className={input} />
          </label>
        )}

        {!signedIn && target === "site" && (
          <label className={page ? "block" : "mt-3 block"}>
            <span className="mb-1.5 block text-sm font-medium text-neutral-800">{L("Your email (optional)", "আপনার ইমেইল (ঐচ্ছিক)")}</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value.slice(0, 255))} placeholder="you@example.com" autoComplete="email" className={input} />
            <span className="mt-1 block text-xs text-neutral-500">{L("We'll write back when it's fixed.", "সমাধান হলে আমরা জানিয়ে দেব।")}</span>
          </label>
        )}

        {needsCaptcha && (
          <div className={page ? "" : "mt-4"}>
            <span className="mb-1.5 block text-sm font-medium text-neutral-800">{L("Security check — add the numbers", "নিরাপত্তা যাচাই — যোগফল লিখুন")}</span>
            {challenge ? (
              <Captcha initial={challenge} refreshKey={captchaKey} onChange={setCaptcha} name={`report-captcha-${variant}`} />
            ) : (
              <span className="block h-12 animate-pulse rounded-xl bg-neutral-100" />
            )}
          </div>
        )}

        {error && (
          <p role="alert" className={`rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700 ${page ? "" : "mt-3"}`}>
            {error}
          </p>
        )}
      </div>

      <div
        className={
          page
            ? "flex flex-wrap items-center justify-end gap-2"
            : "flex justify-end gap-2 border-t border-neutral-100 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:pb-5"
        }
      >
        {onCancel && (
          <button type="button" onClick={onCancel} disabled={busy} className="h-10 rounded-xl border border-neutral-200 px-4 text-sm font-medium hover:bg-neutral-50">
            {L("Cancel", "বাতিল")}
          </button>
        )}
        <button
          type="submit"
          disabled={!canSend}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {L("Send report", "রিপোর্ট পাঠান")}
        </button>
      </div>
    </form>
  );
}
