"use client";

import { Flag } from "lucide-react";

import Link from "@/app/components/locale-link";
import { useReportHref } from "@/app/components/report/report-button";
import { useI18n } from "@/lib/i18n/client";

/** Desktop header shortcut to /report, remembering the current page. */
export default function HeaderReportLink({ className = "" }: { className?: string }) {
  const { L } = useI18n();
  const href = useReportHref();
  const label = L("Report a problem", "সমস্যা জানান");
  return (
    <Link
      href={href}
      title={label}
      aria-label={label}
      className={`h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-neutral-600 transition hover:bg-neutral-100 hover:text-neutral-950 ${className}`}
    >
      <Flag className="h-[17px] w-[17px] shrink-0" aria-hidden />
      <span className="hidden xl:inline">{L("Report", "রিপোর্ট")}</span>
    </Link>
  );
}
