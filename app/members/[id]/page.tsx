import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import {
  BadgeCheck,
  Briefcase,
  Building2,
  CalendarDays,
  Eye,
  Heart,
  MessageCircle,
  PenLine,
  UserRoundPen,
} from "lucide-react";

import BlueprintBackdrop from "@/app/components/blueprint-backdrop";
import Breadcrumbs from "@/app/components/breadcrumbs";
import Link from "@/app/components/locale-link";
import MemberAvatar from "@/app/components/members/member-avatar";
import ProjectCard from "@/app/components/project-card";
import PostShareButton from "@/app/components/blog/post-share-button";
import ReportButton from "@/app/components/report/report-button";
import { getSessionUser } from "@/lib/auth/session";
import { getI18n } from "@/lib/i18n/server";
import {
  resolveMember,
  getMemberComments,
  getMemberPosts,
  getMemberProjects,
} from "@/lib/members";
import { pageMeta } from "@/lib/seo";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const { L, locale } = await getI18n();
  const found = await resolveMember(id);
  if (!found)
    return {
      title: L("Member not found", "সদস্য পাওয়া যায়নি"),
      robots: { index: false },
    };
  const { member, canonical } = found;
  const name = member.full_name || L("Member", "সদস্য");
  return {
    ...pageMeta({
      locale,
      og: { title: "Member profile" },
      path: `/members/${canonical}`,
      title: L(`${name} — Nirdeshona Web`, `${name} — নির্দেশনা ওয়েব`),
      description:
        member.bio ||
        L(`${name} on Nirdeshona Web.`, `নির্দেশনা ওয়েবে ${name}।`),
    }),
    // People's pages stay out of search engines.
    robots: { index: false, follow: true },
  };
}

export default async function MemberPage({ params }: Params) {
  const { id: handle } = await params;
  const { L, locale, stat, date, lp } = await getI18n();
  const found = await resolveMember(handle);
  if (!found) notFound();
  const { member, canonical } = found;
  // Old ids and old usernames land on the current address.
  if (decodeURIComponent(handle) !== canonical)
    permanentRedirect(lp(`/members/${canonical}`));
  const id = member.id;
  const [comments, posts, clients, viewer] = await Promise.all([
    getMemberComments(id, locale),
    getMemberPosts(id, locale),
    member.is_client ? getMemberProjects(id, locale) : Promise.resolve([]),
    getSessionUser(),
  ]);
  const projectCount = clients.reduce((n, c) => n + c.projects.length, 0);
  const name = member.full_name || L("Member", "সদস্য");

  const stats = [
    ...(member.post_count > 0
      ? [
          {
            icon: PenLine,
            value: member.post_count,
            label: L("Articles", "লেখা"),
          },
        ]
      : []),
    ...(projectCount > 0
      ? [
          {
            icon: Briefcase,
            value: projectCount,
            label: L("Projects", "প্রজেক্ট"),
          },
        ]
      : []),
    {
      icon: MessageCircle,
      value: member.comment_count,
      label: L("Comments", "মন্তব্য"),
    },
    {
      icon: Heart,
      value: member.reactions_received,
      label: L("Reactions received", "পাওয়া রিঅ্যাকশন"),
    },
  ];
  const longDate = { day: "numeric", month: "long", year: "numeric" } as const;

  return (
    <>
      <section className="relative overflow-hidden border-b border-neutral-200">
        <BlueprintBackdrop focus="header" />
        <div className="relative mx-auto max-w-5xl px-4 pb-8 pt-6 sm:px-6 sm:pb-10 sm:pt-10 lg:px-8">
          <Breadcrumbs
            items={[
              { label: L("Members", "সদস্য"), href: "/members" },
              { label: name },
            ]}
          />

          <div className="mt-7 grid grid-cols-[auto_minmax(0,1fr)] items-end gap-x-5 gap-y-4 sm:mt-9 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center sm:gap-x-6">
            <MemberAvatar
              name={member.full_name}
              url={member.avatar_url}
              className="col-start-1 row-start-1 h-[88px] w-[88px] text-2xl shadow-[0_8px_24px_rgba(0,0,0,0.12)] ring-4 ring-white sm:h-28 sm:w-28 sm:text-3xl"
            />

            <div className="col-start-2 row-start-1 flex items-center justify-end gap-2 self-end sm:col-start-3 sm:self-center">
              <PostShareButton
                title={name}
                label={L("Share", "শেয়ার")}
                ariaLabel={L("Share this profile", "প্রোফাইলটি শেয়ার করুন")}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3.5 text-sm font-medium text-neutral-700 shadow-sm transition hover:border-neutral-300 hover:text-neutral-950"
              />
              {viewer?.id === member.id ? (
                <Link
                  href="/profile"
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-neutral-950 px-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-neutral-800"
                >
                  <UserRoundPen className="h-4 w-4" aria-hidden />
                  {L("Edit profile", "প্রোফাইল এডিট")}
                </Link>
              ) : (
                <ReportButton
                  target="user"
                  targetId={member.id}
                  label={L("Report", "রিপোর্ট")}
                  sentLabel={L("Reported", "রিপোর্ট করা হয়েছে")}
                  title={L("Report this member", "সদস্যকে রিপোর্ট করুন")}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3.5 text-sm font-medium text-neutral-700 shadow-sm transition hover:border-neutral-300 hover:text-neutral-950 disabled:border-emerald-200 disabled:bg-emerald-50 disabled:text-emerald-800"
                />
              )}
            </div>

            <div className="col-span-2 min-w-0 sm:col-span-1 sm:col-start-2 sm:row-start-1">
              <h1 className="break-words text-[1.75rem] font-bold leading-tight tracking-[-0.03em] text-neutral-950 sm:text-4xl">
                {name}
              </h1>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-neutral-500">
                {member.username && (
                  <span className="font-medium text-neutral-700">
                    @{member.username}
                  </span>
                )}
                {member.username && (
                  <span aria-hidden className="text-neutral-300">
                    •
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                  {L(
                    `Joined ${date(member.joined_at, { month: "long", year: "numeric" })}`,
                    `যোগ দিয়েছেন ${date(member.joined_at, { month: "long", year: "numeric" })}`,
                  )}
                </span>
              </p>
              {(member.is_team || member.is_client || member.company) && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {member.is_team && (
                    <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-sky-50 px-2.5 text-xs font-semibold text-sky-700 ring-1 ring-inset ring-sky-200/70">
                      <BadgeCheck className="h-3.5 w-3.5" aria-hidden />
                      {L("Nirdeshona team", "নির্দেশনা টিম")}
                    </span>
                  )}
                  {member.is_client && (
                    <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200/70">
                      <Briefcase className="h-3.5 w-3.5" aria-hidden />
                      {clients.length > 0
                        ? L(
                            `Client · ${clients.map((c) => c.name).join(", ")}`,
                            `ক্লায়েন্ট · ${clients.map((c) => c.name).join(", ")}`,
                          )
                        : L("Client", "ক্লায়েন্ট")}
                    </span>
                  )}
                  {member.company && (
                    <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-white px-2.5 text-xs font-medium text-neutral-700 ring-1 ring-inset ring-neutral-200">
                      <Building2
                        className="h-3.5 w-3.5 text-neutral-400"
                        aria-hidden
                      />
                      {member.company}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {member.bio && (
            <p className="mt-6 max-w-2xl whitespace-pre-line text-[15px] leading-7 text-neutral-700 sm:text-base">
              {member.bio}
            </p>
          )}

          <ul
            className={`mt-7 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-200 shadow-sm [&>li:last-child:nth-child(odd)]:col-span-2 ${
              stats.length === 4 ? "sm:grid-cols-4" : stats.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"
            } sm:[&>li:last-child:nth-child(odd)]:col-span-1`}
          >
            {stats.map(({ icon: Icon, value, label }) => (
              <li key={label} className="bg-white px-4 py-3.5 sm:px-5 sm:py-4">
                <p className="text-xl font-bold tracking-tight text-neutral-950 sm:text-2xl">
                  {stat(value)}
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-neutral-500 sm:text-[13px]">
                  <Icon
                    className="h-3.5 w-3.5 shrink-0 text-neutral-400"
                    aria-hidden
                  />
                  {label}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <div className="flex flex-col gap-12">
          {clients.some((c) => c.projects.length > 0) && (
            <div>
              <h2 className="text-lg font-semibold text-neutral-950">
                {L("Projects", "প্রজেক্ট")}
              </h2>
              <p className="mt-1 text-sm text-neutral-500">
                {L(
                  `Projects we've built with ${clients.map((c) => c.name).join(", ")}.`,
                  `${clients.map((c) => c.name).join(", ")}-এর সঙ্গে আমাদের প্রজেক্ট।`,
                )}
              </p>
              <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
                {clients
                  .flatMap((c) => c.projects)
                  .map((p) => (
                    <ProjectCard key={p.id} project={p} />
                  ))}
              </div>
            </div>
          )}

          {posts.length > 0 && (
            <div>
              <h2 className="text-lg font-semibold text-neutral-950">
                {L("Articles", "লেখা")}
              </h2>
              <ul className="mt-4 divide-y divide-neutral-100 overflow-hidden rounded-2xl border border-neutral-200 bg-white">
                {posts.map((p) => (
                  <li key={p.slug}>
                    <Link
                      href={`/blog/${p.slug}`}
                      className="flex items-center justify-between gap-4 px-5 py-4 transition hover:bg-neutral-50"
                    >
                      <span className="min-w-0">
                        <span className="block font-medium text-neutral-950">
                          {p.title}
                        </span>
                        <span className="mt-0.5 block text-xs text-neutral-500">
                          {date(p.published_at, longDate)}
                        </span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs text-neutral-500">
                        <Eye className="h-3.5 w-3.5" aria-hidden />{" "}
                        {stat(p.views_count)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <h2 className="text-lg font-semibold text-neutral-950">
              {L("Recent comments", "সাম্প্রতিক মন্তব্য")}
            </h2>
            {comments.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed border-neutral-300 bg-white px-5 py-8 text-center text-sm text-neutral-500">
                {L(
                  `${name} hasn't commented yet.`,
                  `${name} এখনো কোনো মন্তব্য করেননি।`,
                )}
              </p>
            ) : (
              <ul className="mt-4 flex flex-col gap-3">
                {comments.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/blog/${c.post_slug}#comment-${c.id}`}
                      className="block rounded-2xl border border-neutral-200 bg-white p-5 transition hover:border-neutral-300"
                    >
                      <p className="line-clamp-3 whitespace-pre-line text-[15px] leading-6 text-neutral-800">
                        {c.content}
                      </p>
                      <p className="mt-3 text-xs text-neutral-500">
                        {L("On ", "")}
                        <span className="font-medium text-neutral-700">
                          {c.post_title}
                        </span>
                        {L("", "-এ")} · {date(c.created_at, longDate)}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
