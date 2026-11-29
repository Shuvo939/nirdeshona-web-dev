import type { Metadata } from "next";
import { BadgeCheck, ChevronLeft, ChevronRight, MessageCircle, PenLine, Search, Users } from "lucide-react";

import Link from "@/app/components/locale-link";
import { PageHero } from "@/app/components/marketing";
import { memberPath } from "@/lib/usernames";
import MemberAvatar from "@/app/components/members/member-avatar";
import NavSubmitButton from "@/app/components/nav-submit-button";
import { getI18n } from "@/lib/i18n/server";
import { listMembers, MEMBERS_PER_PAGE } from "@/lib/members";
import { pageMeta } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const { L, locale } = await getI18n();
  return {
    ...pageMeta({
      locale,
      og: { title: "Members" },
      path: "/members",
      title: L("Members — Nirdeshona Web", "সদস্য — নির্দেশনা ওয়েব"),
      description: L("People who write and take part in the conversation on Nirdeshona Web.", "নির্দেশনা ওয়েবে যাঁরা লেখেন ও আলোচনায় অংশ নেন।"),
    }),
    // People's pages stay out of search engines.
    robots: { index: false, follow: true },
  };
}

export default async function MembersPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const params = await searchParams;
  const q = params.q?.trim().slice(0, 80) ?? "";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const { L, stat, num, date } = await getI18n();
  const { members, total } = await listMembers({ q, page });
  const pages = Math.max(1, Math.ceil(total / MEMBERS_PER_PAGE));
  const href = (p: number) => `/members?${new URLSearchParams({ ...(q ? { q } : {}), ...(p > 1 ? { page: String(p) } : {}) })}`;

  return (
    <>
      <PageHero
        title={L("Members", "সদস্য")}
        description={L("Our team, clients and readers who write, comment and share what they know.", "আমাদের টিম, ক্লায়েন্ট আর পাঠকেরা — যাঁরা লেখেন, মন্তব্য করেন আর নিজের জানা ভাগ করে নেন।")}
        breadcrumbs={[{ label: L("Members", "সদস্য") }]}
      >
        <form action="/members" role="search" className="flex w-full max-w-xl items-center gap-2 rounded-full border border-neutral-200 bg-white p-1.5 pl-4 shadow-sm">
          <Search className="h-4 w-4 shrink-0 text-neutral-400" aria-hidden />
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder={L("Search by name or organisation…", "নাম বা প্রতিষ্ঠান দিয়ে খুঁজুন…")}
            aria-label={L("Search members", "সদস্য খুঁজুন")}
            className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
          <NavSubmitButton className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full bg-neutral-950 px-4 text-sm font-semibold text-white hover:bg-neutral-800">
            {L("Search", "খুঁজুন")}
          </NavSubmitButton>
        </form>
      </PageHero>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        {members.length === 0 ? (
          <div className="mx-auto flex max-w-md flex-col items-center rounded-3xl border border-dashed border-neutral-300 bg-white px-6 py-14 text-center">
            <Users className="h-8 w-8 text-neutral-400" aria-hidden />
            <p className="mt-4 font-semibold text-neutral-950">{q ? L("No members match that search.", "এই নামে কোনো সদস্য পাওয়া যায়নি।") : L("No members yet.", "এখনো কোনো সদস্য নেই।")}</p>
            {q && (
              <Link href="/members" className="mt-4 text-sm font-medium text-neutral-700 underline">
                {L("Show everyone", "সবাইকে দেখুন")}
              </Link>
            )}
          </div>
        ) : (
          <>
            <p className="mb-6 text-sm text-neutral-500">
              {q ? L(`${stat(total)} members match “${q}”`, `“${q}” — ${stat(total)} জন সদস্য`) : L(`${stat(total)} members`, `${stat(total)} জন সদস্য`)}
            </p>
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {members.map((m) => (
                <li key={m.id}>
                  <Link
                    href={memberPath(m.id, m.username)}
                    className="group flex h-full flex-col rounded-3xl border border-neutral-200 bg-white p-5 transition hover:border-neutral-300 hover:shadow-[0_16px_40px_rgb(var(--c-black)/0.06)]"
                  >
                    <div className="flex items-center gap-3.5">
                      <MemberAvatar name={m.full_name} url={m.avatar_url} className="h-12 w-12 text-sm" />
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 font-semibold text-neutral-950">
                          <span className="truncate">{m.full_name || L("Member", "সদস্য")}</span>
                          {m.is_team && <BadgeCheck className="h-4 w-4 shrink-0 text-sky-600" aria-label={L("Nirdeshona team", "নির্দেশনা টিম")} />}
                          {m.is_client && !m.is_team && (
                            <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">{L("Client", "ক্লায়েন্ট")}</span>
                          )}
                        </p>
                        <p className="truncate text-xs text-neutral-500">
                          {m.company || L(`Joined ${date(m.joined_at, { month: "long", year: "numeric" })}`, `যোগ দিয়েছেন ${date(m.joined_at, { month: "long", year: "numeric" })}`)}
                        </p>
                      </div>
                    </div>
                    {m.bio && <p className="mt-4 line-clamp-2 text-sm leading-6 text-neutral-600">{m.bio}</p>}
                    <div className="mt-auto flex items-center gap-4 pt-4 text-xs text-neutral-500">
                      {m.post_count > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <PenLine className="h-3.5 w-3.5" aria-hidden />
                          {L(`${stat(m.post_count)} articles`, `${stat(m.post_count)}টি লেখা`)}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden />
                        {L(`${stat(m.comment_count)} comments`, `${stat(m.comment_count)}টি মন্তব্য`)}
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>

            {pages > 1 && (
              <nav className="mt-10 flex items-center justify-center gap-2" aria-label={L("Pages", "পৃষ্ঠা")}>
                {page > 1 && (
                  <Link href={href(page - 1)} className="inline-flex h-10 items-center gap-1 rounded-full border border-neutral-200 bg-white px-4 text-sm font-medium text-neutral-700 hover:border-neutral-300">
                    <ChevronLeft className="h-4 w-4" aria-hidden /> {L("Previous", "আগের")}
                  </Link>
                )}
                <span className="px-3 text-sm text-neutral-500">{L(`Page ${page} of ${pages}`, `পৃষ্ঠা ${num(page)} / ${num(pages)}`)}</span>
                {page < pages && (
                  <Link href={href(page + 1)} className="inline-flex h-10 items-center gap-1 rounded-full border border-neutral-200 bg-white px-4 text-sm font-medium text-neutral-700 hover:border-neutral-300">
                    {L("Next", "পরের")} <ChevronRight className="h-4 w-4" aria-hidden />
                  </Link>
                )}
              </nav>
            )}
          </>
        )}
      </section>
    </>
  );
}
