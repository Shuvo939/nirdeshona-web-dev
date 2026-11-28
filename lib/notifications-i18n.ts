// Notifications are stored in English (one row, many readers). This turns the
// known patterns into natural Bangla at display time; anything unknown is shown as-is.
// Client-safe: no server imports.

import type { Locale } from "@/lib/i18n/config";
import { REASON_LABEL, TARGET_LABEL } from "@/lib/report-reasons";

export type NotificationKind = "comment" | "reply" | "mention" | "reaction" | "ticket" | "access" | "quote" | "contact" | "report" | "system";

const reasonBn = (en: string) => Object.values(REASON_LABEL).find((r) => r.en === en)?.bn ?? en;
const targetBn = (en: string) => Object.values(TARGET_LABEL).find((t) => t.en === en)?.bn ?? en;

const bnDigits = (s: string) => s.replace(/[0-9]/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);
const who = (name: string) => (name === "Someone" ? "কেউ একজন" : name);

const TITLE_RULES: [RegExp, (...m: string[]) => string][] = [
  [/^(.+) replied to your comment$/, (n) => `${who(n)} আপনার মন্তব্যের উত্তর দিয়েছেন`],
  [/^(.+) mentioned you in a comment$/, (n) => `${who(n)} একটি মন্তব্যে আপনাকে উল্লেখ করেছেন`],
  [/^Your (.+) report was resolved$/, (t) => `${targetBn(t)} নিয়ে আপনার রিপোর্টের সমাধান হয়েছে`],
  [/^Your (.+) report was reviewed$/, (t) => `${targetBn(t)} নিয়ে আপনার রিপোর্টটি দেখা হয়েছে`],
  [/^New (.+) report: (.+)$/, (t, r) => `নতুন রিপোর্ট (${targetBn(t)}): ${reasonBn(r)}`],
  [/^(.+) commented on “(.+)”$/, (n, t) => `${who(n)} “${t}” লেখায় মন্তব্য করেছেন`],
  [/^(.+) reacted to your comment$/, (n) => `${who(n)} আপনার মন্তব্যে রিঅ্যাকশন দিয়েছেন`],
  [/^(.+) reacted to “(.+)”$/, (n, t) => `${who(n)} “${t}” লেখায় রিঅ্যাকশন দিয়েছেন`],
  [/^You now have access to (.+)$/, (c) => `${c}-এর ক্লায়েন্ট পোর্টাল আপনার জন্য চালু হয়েছে`],
  [/^New ticket #(\d+): (.+)$/, (n, s) => `নতুন টিকেট #${bnDigits(n)}: ${s}`],
  [/^New reply on #(\d+)$/, (n) => `টিকেট #${bnDigits(n)}-এ নতুন উত্তর`],
  [/^Ticket #(\d+) updated$/, (n) => `টিকেট #${bnDigits(n)} আপডেট হয়েছে`],
  [/^New quote request (\S+) from (.+)$/, (r, n) => `${n} নতুন কোটেশন অনুরোধ পাঠিয়েছেন (${r})`],
  [/^New message from (.+)$/, (n) => `${n} নতুন বার্তা পাঠিয়েছেন`],
];

const MESSAGE_RULES: [RegExp, (...m: string[]) => string][] = [
  [/^Thanks — we've taken action\.$/, () => "ধন্যবাদ — আমরা ব্যবস্থা নিয়েছি।"],
  [/^We looked into it and found nothing that breaks our rules\.$/, () => "আমরা বিষয়টি দেখেছি, নিয়মবিরুদ্ধ কিছু পাইনি।"],
  [/^Your client portal is ready — see project progress and open support tickets\.$/, () => "আপনার ক্লায়েন্ট পোর্টাল প্রস্তুত — প্রজেক্টের অগ্রগতি দেখুন, সাপোর্ট টিকেট খুলুন।"],
];

function apply(text: string, rules: [RegExp, (...m: string[]) => string][]) {
  for (const [re, fn] of rules) {
    const m = text.match(re);
    if (m) return fn(...m.slice(1));
  }
  return text;
}

/** "Rahim reacted to your comment" + 2 more → "Rahim and 2 others reacted to your comment". */
function stacked(title: string, others: number, locale: Locale) {
  if (others < 1) return title;
  if (locale === "bn") {
    const m = title.match(/^(.+?) (আপনার|“)/);
    return m ? title.replace(m[1], `${m[1]} ও আরও ${bnDigits(String(others))} জন`) : title;
  }
  const m = title.match(/^(.+?) (reacted|replied|commented)/);
  return m ? title.replace(m[1], `${m[1]} and ${others} ${others === 1 ? "other" : "others"}`) : title;
}

export function localizeNotification<T extends { title: string; message: string | null; group_count?: number | null }>(n: T, locale: Locale): T {
  const others = Math.max(0, Number(n.group_count ?? 1) - 1);
  const title = locale === "bn" ? apply(n.title, TITLE_RULES) : n.title;
  const message = locale === "bn" && n.message ? apply(n.message, MESSAGE_RULES) : n.message;
  return { ...n, title: stacked(title, others, locale), message };
}

/** Older rows used 'comment' for replies too; infer a better kind from the title. */
export function notificationKind(type: string, title: string): NotificationKind {
  if (type === "comment" && / replied to your comment$/.test(title)) return "reply";
  if (["comment", "reply", "mention", "reaction", "ticket", "access", "quote", "contact", "report"].includes(type)) return type as NotificationKind;
  return "system";
}
