import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BadgeCheck, Briefcase, Building2, CalendarDays, Eye, Heart, MessageCircle, PenLine } from "lucide-react";

import BlueprintBackdrop from "@/app/components/blueprint-backdrop";
import Breadcrumbs from "@/app/components/breadcrumbs";
import Link from "@/app/components/locale-link";
import MemberAvatar from "@/app/components/members/member-avatar";
import ProjectCard from "@/app/components/project-card";
import ReportButton from "@/app/components/report/report-button";
import { getSessionUser } from "@/lib/auth/session";
import { getI18n } from "@/lib/i18n/server";
import { getMember, getMemberComments, getMemberPosts, getMemberProjects } from "@/lib/members";
import { pageMeta } from "@/lib/seo";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const { L, locale } = await getI18n();
  const member = await getMember(id);
  if (!member) return { title: L("Member not found", "সদস্য পাওয়া যায়নি"), robots: { index: false } };
  const name = member.full_name || L("Member", "সদস্য");
  return {
    ...pageMeta({
      locale,
      og: { title: "Member profile" },
      path: `/members/${id}`,
      title: L(`${name} — Nirdeshona Web`, `${name} — নির্দেশনা ওয়েব`),
      description: member.bio || L(`${name} on Nirdeshona Web.`, `নির্দেশনা ওয়েবে ${name}।`),
    }),
    // People's pages stay out of search engines.
    robots: { index: false, follow: true },
  };
}

export default async function MemberPage({ params }: Params) {
  const { id } = await params;
  const { L, locale, stat, date } = await getI18n();
  const member = await getMember(id);
  if (!member) notFound();
  const [comments, posts, clients, viewer] = await Promise.all([
    getMemberComments(id, locale),
    getMemberPosts(id, locale),
    member.is_client ? getMemberProjects(id, locale) : Promise.resolve([]),
    getSessionUser(),
  ]);
  const projectCount = clients.reduce((n, c) => n + c.projects.length, 0);
  const name = member.full_name || L("Member", "সদস্য");

  const stats = [
    ...(member.post_count > 0 ? [{ icon: PenLine, value: member.post_count, label: L("Articles", "লেখা") }] : []),
    ...(projectCount > 0 ? [{ icon: Briefcase, value: projectCount, label: L("Projects", "প্রজেক্ট") }] : []),
    { icon: MessageCircle, value: member.comment_count, label: L("Comments", "মন্তব্য") },
    { icon: Heart, value: member.reactions_received, label: L("Reactions received", "পাওয়া রিঅ্যাকশন") },
  ];
  const longDate = { day: "numeric", month: "long", year: "numeric" } as const;

  return (
    <>
      <section className="relative overflow-hidden border-b border-neutral-200">
        <BlueprintBackdrop focus="header" />
        <div className="relative mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <Breadcrumbs items={[{ label: L("Members", "সদস্য"), href: "/members" }, { label: name }]} />
          <div className="mt-8 flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-6">
            <MemberAvatar name={member.full_name} url={member.avatar_url} className="h-24 w-24 text-2xl shadow-lg ring-4 ring-white sm:h-28 sm:w-28" />
            <div className="min-w-0 flex-1">
              <h1 className="text-3xl font-bold tracking-[-0.03em] text-neutral-950 sm:text-4xl">
                <span className="break-words">{name}</span>
              </h1>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-neutral-600">
                {member.is_team && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700">
                    <BadgeCheck className="h-3.5 w-3.5" aria-hidden />
                    {L("Nirdeshona team", "নির্দেশনা টিম")}
                  </span>
                )}
                {member.is_client && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                    <Briefcase className="h-3.5 w-3.5" aria-hidden />
                    {clients.length > 0
                      ? L(`Client · ${clients.map((c) => c.name).join(", ")}`, `ক্লায়েন্ট · ${clients.map((c) => c.name).join(", ")}`)
                      : L("Client", "ক্লায়েন্ট")}
                  </span>
                )}
                {member.company && (
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="h-4 w-4 text-neutral-400" aria-hidden />
                    {member.company}
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="h-4 w-4 text-neutral-400" aria-hidden />
                  {L(`Joined ${date(member.joined_at, { month: "long", year: "numeric" })}`, `যোগ দিয়েছেন ${date(member.joined_at, { month: "long", year: "numeric" })}`)}
                </span>
              </div>
            </div>
          </div>
          {member.bio && <p className="mt-6 max-w-2xl whitespace-pre-line text-base leading-7 text-neutral-700">{member.bio}</p>}
          {viewer?.id !== member.id && (
            <div className="mt-6">
              <ReportButton
                target="user"
                targetId={member.id}
                label={L("Report member", "সদস্যকে রিপোর্ট করুন")}
                className="inline-flex items-center gap-1.5 text-xs text-neutral-400 transition hover:text-neutral-700"
                iconClassName="h-3.5 w-3.5"
              />
            </div>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <ul className={`grid grid-cols-2 gap-3 ${stats.length >= 3 ? "sm:grid-cols-3" : ""} ${stats.length >= 4 ? "lg:grid-cols-4" : ""}`}>
          {stats.map(({ icon: Icon, value, label }) => (
            <li key={label} className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
              <Icon className="h-4 w-4 text-neutral-400" aria-hidden />
              <p className="mt-3 text-2xl font-bold tracking-tight text-neutral-950">{stat(value)}</p>
              <p className="mt-0.5 text-xs text-neutral-500 sm:text-sm">{label}</p>
            </li>
          ))}
        </ul>

        {clients.some((c) => c.projects.length > 0) && (
          <div className="mt-12">
            <h2 className="text-lg font-semibold text-neutral-950">{L("Projects", "প্রজেক্ট")}</h2>
            <p className="mt-1 text-sm text-neutral-500">
              {L(
                `Projects we've built with ${clients.map((c) => c.name).join(", ")}.`,
                `${clients.map((c) => c.name).join(", ")}-এর সঙ্গে আমাদের প্রজেক্ট।`,
              )}
            </p>
            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
              {clients.flatMap((c) => c.projects).map((p) => (
                <ProjectCard key={p.id} project={p} />
              ))}
            </div>
          </div>
        )}

        {posts.length > 0 && (
          <div className="mt-12">
            <h2 className="text-lg font-semibold text-neutral-950">{L("Articles", "লেখা")}</h2>
            <ul className="mt-4 divide-y divide-neutral-100 overflow-hidden rounded-2xl border border-neutral-200 bg-white">
              {posts.map((p) => (
                <li key={p.slug}>
                  <Link href={`/blog/${p.slug}`} className="flex items-center justify-between gap-4 px-5 py-4 transition hover:bg-neutral-50">
                    <span className="min-w-0">
                      <span className="block font-medium text-neutral-950">{p.title}</span>
                      <span className="mt-0.5 block text-xs text-neutral-500">{date(p.published_at, longDate)}</span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs text-neutral-500">
                      <Eye className="h-3.5 w-3.5" aria-hidden /> {stat(p.views_count)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-12">
          <h2 className="text-lg font-semibold text-neutral-950">{L("Recent comments", "সাম্প্রতিক মন্তব্য")}</h2>
          {comments.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-neutral-300 bg-white px-5 py-8 text-center text-sm text-neutral-500">
              {L(`${name} hasn't commented yet.`, `${name} এখনো কোনো মন্তব্য করেননি।`)}
            </p>
          ) : (
            <ul className="mt-4 flex flex-col gap-3">
              {comments.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/blog/${c.post_slug}#comment-${c.id}`}
                    className="block rounded-2xl border border-neutral-200 bg-white p-5 transition hover:border-neutral-300"
                  >
                    <p className="line-clamp-3 whitespace-pre-line text-[15px] leading-6 text-neutral-800">{c.content}</p>
                    <p className="mt-3 text-xs text-neutral-500">
                      {L("On ", "")}
                      <span className="font-medium text-neutral-700">{c.post_title}</span>
                      {L("", "-এ")} · {date(c.created_at, longDate)}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </>
  );
}
