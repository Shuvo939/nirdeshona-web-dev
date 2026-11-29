"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Check, Flag } from "lucide-react";

import { useI18n } from "@/lib/i18n/client";
import type { ReportTarget } from "@/lib/report-reasons";

import ReportDialog from "./report-dialog";

/** A small "Report" button that opens the report dialog and confirms when sent. */
export default function ReportButton({
  target,
  targetId = null,
  label,
  className = "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-3.5 text-sm font-medium text-neutral-600 transition hover:border-neutral-300 hover:text-neutral-950 disabled:cursor-default disabled:border-emerald-200 disabled:bg-emerald-50 disabled:text-emerald-800",
  iconClassName = "h-4 w-4",
  sentLabel,
  title,
}: {
  target: ReportTarget;
  targetId?: string | null;
  label?: string;
  className?: string;
  iconClassName?: string;
  /** Shorter text after sending, for tight rows. */
  sentLabel?: string;
  title?: string;
}) {
  const { L } = useI18n();
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className} disabled={sent} title={title}>
        {sent ? <Check className={iconClassName} aria-hidden /> : <Flag className={iconClassName} aria-hidden />}
        {sent ? (sentLabel ?? L("Reported — thank you", "রিপোর্ট পাঠানো হয়েছে — ধন্যবাদ")) : label ?? L("Report", "রিপোর্ট")}
      </button>
      {open && (
        <ReportDialog
          target={target}
          targetId={targetId}
          onClose={() => setOpen(false)}
          onDone={() => {
            setOpen(false);
            setSent(true);
          }}
        />
      )}
    </>
  );
}

/**
 * A visible "Found a problem here?" strip with the report button, used under
 * articles and on project pages.
 */
export function ReportStrip({ target, targetId, text, label }: { target: ReportTarget; targetId: string; text: string; label: string }) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-neutral-50/70 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-center gap-2 text-sm text-neutral-600">
        <Flag className="h-4 w-4 shrink-0 text-neutral-400" aria-hidden />
        {text}
      </p>
      <div className="shrink-0">
        <ReportButton target={target} targetId={targetId} label={label} />
      </div>
    </div>
  );
}

/** Link to /report that remembers which page the person was on. */
export function useReportHref() {
  const pathname = usePathname() ?? "";
  return pathname && !/\/reports?$/.test(pathname) ? `/report?from=${encodeURIComponent(pathname)}` : "/report";
}
