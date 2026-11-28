"use client";

import { useState } from "react";
import { Check, Flag } from "lucide-react";

import { useI18n } from "@/lib/i18n/client";
import type { ReportTarget } from "@/lib/report-reasons";

import ReportDialog from "./report-dialog";

/** A small "Report" button that opens the report dialog and confirms when sent. */
export default function ReportButton({
  target,
  targetId = null,
  label,
  className = "inline-flex items-center gap-1.5 text-sm text-neutral-500 transition hover:text-neutral-950",
  iconClassName = "h-4 w-4",
}: {
  target: ReportTarget;
  targetId?: string | null;
  label?: string;
  className?: string;
  iconClassName?: string;
}) {
  const { L } = useI18n();
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className} disabled={sent}>
        {sent ? <Check className={iconClassName} aria-hidden /> : <Flag className={iconClassName} aria-hidden />}
        {sent ? L("Reported — thank you", "রিপোর্ট পাঠানো হয়েছে — ধন্যবাদ") : label ?? L("Report", "রিপোর্ট")}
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
