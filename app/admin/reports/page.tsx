import Link from "next/link";
import { Ban, CheckCircle2, ExternalLink, EyeOff, Flag, RotateCcw, XCircle } from "lucide-react";

import MarkReadOnView from "@/app/components/notifications/mark-read-on-view";
import SubmitButton from "@/app/components/submit-button";
import { requireAdmin } from "@/lib/auth/require-admin";
import { sql } from "@/lib/db";
import { REASON_LABEL, REPORT_TARGETS, TARGET_LABEL, type ReportReason, type ReportTarget } from "@/lib/report-reasons";

import { AdminHeader, Avatar, Empty, FilterTabs, Pager, pageParam, timeAgo } from "../admin-ui";
import { hideReportedComment, setReportStatus, suspendReportedUser } from "./actions";

export const dynamic = "force-dynamic";
const PER_PAGE = 20;
const STATUSES = ["open", "resolved", "dismissed", "all"] as const;
type Status = (typeof STATUSES)[number];

type Row = {
  id: string;
  target_type: ReportTarget;
  target_id: string | null;
  page_url: string | null;
  reason: ReportReason;
  details: string | null;
  status: "open" | "resolved" | "dismissed";
  admin_note: string | null;
  created_at: string;
  resolved_at: string | null;
  reporter_id: string | null;
  reporter_name: string | null;
  reporter_avatar: string | null;
  reporter_email: string | null;
  resolver_name: string | null;
  same_count: number;
  // target details
  title: string | null;
  excerpt: string | null;
  href: string | null;
  target_hidden: boolean | null;
  target_owner_id: string | null;
  target_owner_name: string | null;
};

export default async function AdminReportsPage({ searchParams }: { searchParams: Promise<{ s?: string; t?: string; page?: string; id?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const status: Status = STATUSES.includes(sp.s as Status) ? (sp.s as Status) : sp.id ? "all" : "open";
  const type = REPORT_TARGETS.includes(sp.t as ReportTarget) ? (sp.t as ReportTarget) : null;
  const focus = sp.id && /^[0-9a-f-]{36}$/i.test(sp.id) ? sp.id : null;
  const page = pageParam(sp.page);

  const [rows, [counts]] = await Promise.all([
    sql`
      select r.id, r.target_type, r.target_id, r.page_url, r.reason, r.details, r.status, r.admin_note, r.created_at, r.resolved_at,
             r.reporter_id, rp.full_name as reporter_name, rp.avatar_url as reporter_avatar, coalesce(ru.email, r.reporter_email) as reporter_email,
             rs.full_name as resolver_name,
             (select count(*)::int from reports o where o.target_type = r.target_type and o.target_id is not distinct from r.target_id
               and o.status = 'open' and r.target_type <> 'site') as same_count,
             t.title, t.excerpt, t.href, t.hidden as target_hidden, t.owner_id as target_owner_id, op.full_name as target_owner_name
      from reports r
      left join profiles rp on rp.id = r.reporter_id
      left join users ru on ru.id = r.reporter_id
      left join profiles rs on rs.id = r.resolved_by
      left join lateral (
        select po.title, po.excerpt, '/blog/' || po.slug as href, po.status <> 'published' as hidden, po.author_id as owner_id
          from posts po where r.target_type = 'post' and po.id = r.target_id
        union all
        select po.title, c.content, '/blog/' || po.slug || '#comment-' || c.id, c.status <> 'visible', c.user_id
          from comments c join posts po on po.id = c.post_id where r.target_type = 'comment' and c.id = r.target_id
        union all
        select pr.title, pr.short_description, '/projects/' || pr.slug, false, null::uuid
          from projects pr where r.target_type = 'project' and pr.id = r.target_id
        union all
        select coalesce(nullif(p.full_name, ''), 'Member'), p.bio, '/members/' || p.id, p.is_banned, p.id
          from profiles p where r.target_type = 'user' and p.id = r.target_id
        limit 1
      ) t on true
      left join profiles op on op.id = t.owner_id
      where (${focus}::uuid is null or r.id = ${focus}::uuid)
        and (${status} = 'all' or r.status = ${status})
        and (${type}::text is null or r.target_type = ${type})
      order by (r.status = 'open') desc, r.created_at desc
      limit ${PER_PAGE} offset ${(page - 1) * PER_PAGE}
    `,
    sql`
      select count(*) filter (where status = 'open')::int as open,
             count(*) filter (where status = 'resolved')::int as resolved,
             count(*) filter (where status = 'dismissed')::int as dismissed,
             count(*)::int as all,
             count(*) filter (where (${type}::text is null or target_type = ${type})
               and (${status} = 'all' or status = ${status}))::int as shown
      from reports
    `,
  ]);
  const list = rows as unknown as Row[];

  const href = (next: { s?: Status; t?: ReportTarget | null; page?: number }) => {
    const p = new URLSearchParams();
    const s = next.s ?? status;
    const t = next.t === undefined ? type : next.t;
    if (s !== "open") p.set("s", s);
    if (t) p.set("t", t);
    if (next.page && next.page > 1) p.set("page", String(next.page));
    const q = p.toString();
    return q ? `/admin/reports?${q}` : "/admin/reports";
  };

  return (
    <div className="flex flex-col gap-6">
      <MarkReadOnView link="/admin/reports" />
      <AdminHeader title="Reports" description="Everything people flagged: articles, comments, projects, members and problems with the website." />

      <div className="flex flex-col gap-3">
        <FilterTabs
          active={focus ? "" : status}
          tabs={[
            { value: "open", label: "Open", href: href({ s: "open" }), count: counts.open },
            { value: "resolved", label: "Resolved", href: href({ s: "resolved" }), count: counts.resolved },
            { value: "dismissed", label: "Dismissed", href: href({ s: "dismissed" }), count: counts.dismissed },
            { value: "all", label: "All", href: href({ s: "all" }), count: counts.all },
          ]}
        />
        <div className="flex flex-wrap gap-1.5">
          {[null, ...REPORT_TARGETS].map((t) => (
            <Link
              key={t ?? "any"}
              href={href({ t, page: 1 })}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold capitalize transition ${
                t === type ? "bg-neutral-950 text-white" : "bg-white text-neutral-600 ring-1 ring-neutral-200 hover:bg-neutral-50"
              }`}
            >
              {t ? TARGET_LABEL[t].en : "Everything"}
            </Link>
          ))}
        </div>
        {focus && (
          <Link href="/admin/reports" className="w-fit text-xs font-semibold text-sky-700 hover:underline">
            ← Show all open reports
          </Link>
        )}
      </div>

      {list.length === 0 ? (
        <Empty>{status === "open" ? "No open reports. All clear!" : "Nothing here."}</Empty>
      ) : (
        <ul className="flex flex-col gap-3">
          {list.map((r) => (
            <li
              key={r.id}
              id={`report-${r.id}`}
              className={`rounded-2xl border bg-white p-4 sm:p-5 ${
                r.status === "open" ? (r.id === focus ? "border-red-300 ring-2 ring-red-100" : "border-red-200") : "border-neutral-200"
              }`}
            >
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 font-semibold capitalize text-red-700">
                  <Flag className="h-3 w-3" /> {TARGET_LABEL[r.target_type].en}
                </span>
                <span className="font-semibold text-neutral-900">{REASON_LABEL[r.reason]?.en ?? r.reason}</span>
                {r.same_count > 1 && r.status === "open" && (
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">{r.same_count} open reports on this</span>
                )}
                <span className="text-neutral-400">· {timeAgo(r.created_at)}</span>
                <span
                  className={`ml-auto rounded-full px-2 py-0.5 font-semibold capitalize ${
                    r.status === "open" ? "bg-red-600 text-white" : r.status === "resolved" ? "bg-emerald-50 text-emerald-700" : "bg-neutral-100 text-neutral-600"
                  }`}
                >
                  {r.status}
                </span>
              </div>

              {/* What was reported */}
              <div className="mt-3 rounded-xl bg-neutral-50 px-3.5 py-3">
                {r.target_type === "site" ? (
                  <p className="text-sm text-neutral-800">
                    Website problem{r.page_url ? " on " : ""}
                    {r.page_url && (
                      <a href={r.page_url} target="_blank" rel="noreferrer" className="font-medium text-sky-700 hover:underline">
                        {r.page_url}
                      </a>
                    )}
                  </p>
                ) : r.title ? (
                  <>
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-neutral-950">
                      {r.href ? (
                        <Link href={r.href} target="_blank" className="inline-flex items-center gap-1 hover:underline">
                          {r.target_type === "comment" ? `Comment on “${r.title}”` : r.title}
                          <ExternalLink className="h-3.5 w-3.5 text-neutral-400" />
                        </Link>
                      ) : (
                        r.title
                      )}
                      {r.target_hidden && (
                        <span className="rounded bg-neutral-200 px-1.5 py-0.5 text-[10px] font-semibold text-neutral-700">
                          {r.target_type === "user" ? "Suspended" : r.target_type === "post" ? "Not published" : "Hidden"}
                        </span>
                      )}
                    </p>
                    {r.target_owner_name && r.target_type !== "user" && (
                      <p className="mt-0.5 text-xs text-neutral-500">by {r.target_owner_name}</p>
                    )}
                    {r.excerpt && <p className="mt-1.5 line-clamp-3 whitespace-pre-wrap text-sm leading-6 text-neutral-700">{r.excerpt}</p>}
                  </>
                ) : (
                  <p className="text-sm text-neutral-500">This {TARGET_LABEL[r.target_type].en} no longer exists.</p>
                )}
              </div>

              {r.details && (
                <p className="mt-3 whitespace-pre-wrap rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm leading-6 text-amber-900">
                  “{r.details}”
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                <Avatar name={r.reporter_name ?? r.reporter_email} url={r.reporter_avatar} size="h-6 w-6" />
                {r.reporter_id ? (
                  <Link href={`/members/${r.reporter_id}`} target="_blank" className="font-medium text-neutral-800 hover:underline">
                    {r.reporter_name || "Member"}
                  </Link>
                ) : (
                  <span className="font-medium text-neutral-800">A visitor</span>
                )}
                {r.reporter_email && <span>{r.reporter_email}</span>}
                {r.status !== "open" && r.resolved_at && (
                  <span>
                    · {r.status === "resolved" ? "Resolved" : "Dismissed"}
                    {r.resolver_name ? ` by ${r.resolver_name}` : ""} {timeAgo(r.resolved_at)}
                  </span>
                )}
              </div>
              {r.admin_note && <p className="mt-2 text-xs text-neutral-600">Note: {r.admin_note}</p>}

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-neutral-100 pt-3">
                {r.status === "open" ? (
                  <form action={setReportStatus.bind(null, r.id, "resolved")} className="flex flex-1 flex-wrap items-center gap-2">
                    <input
                      name="note"
                      maxLength={1000}
                      placeholder="Note for the team (optional)"
                      className="h-8 min-w-[180px] flex-1 rounded-lg border border-neutral-200 px-3 text-xs outline-none focus:border-neutral-950"
                    />
                    <Btn icon={<CheckCircle2 className="h-3.5 w-3.5" />}>Resolve</Btn>
                    <Btn icon={<XCircle className="h-3.5 w-3.5" />} formAction={setReportStatus.bind(null, r.id, "dismissed")}>
                      Dismiss
                    </Btn>
                  </form>
                ) : (
                  <form action={setReportStatus.bind(null, r.id, "open")}>
                    <Btn icon={<RotateCcw className="h-3.5 w-3.5" />}>Reopen</Btn>
                  </form>
                )}
                {r.status === "open" && r.target_type === "comment" && r.title && !r.target_hidden && (
                  <form action={hideReportedComment.bind(null, r.id)}>
                    <Btn icon={<EyeOff className="h-3.5 w-3.5" />} danger>
                      Hide comment
                    </Btn>
                  </form>
                )}
                {r.status === "open" && r.target_type === "user" && r.title && !r.target_hidden && (
                  <form action={suspendReportedUser.bind(null, r.id)}>
                    <Btn icon={<Ban className="h-3.5 w-3.5" />} danger>
                      Suspend member
                    </Btn>
                  </form>
                )}
                {r.status === "open" && r.target_type === "post" && r.target_id && (
                  <Link
                    href={`/admin/posts/${r.target_id}/edit`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                  >
                    Edit article
                  </Link>
                )}
                {r.status === "open" && r.target_type === "project" && r.target_id && (
                  <Link
                    href={`/admin/projects/${r.target_id}/edit`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                  >
                    Edit project
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {!focus && <Pager page={page} total={counts.shown} perPage={PER_PAGE} href={(p) => href({ page: p })} />}
    </div>
  );
}

function Btn({
  icon,
  children,
  danger,
  formAction,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
  danger?: boolean;
  formAction?: (formData: FormData) => void | Promise<void>;
}) {
  return (
    <SubmitButton
      icon={icon}
      formAction={formAction}
      className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold disabled:opacity-60 ${
        danger ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100" : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
      }`}
    >
      {children}
    </SubmitButton>
  );
}
