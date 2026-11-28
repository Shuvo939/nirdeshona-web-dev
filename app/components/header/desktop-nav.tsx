"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowRight, ArrowUpRight, ChevronDown, MessageSquareText, Sparkles } from "lucide-react";

import Link from "@/app/components/locale-link";
import { ServiceIcon } from "@/app/components/marketing";
import { getContent } from "@/lib/content";
import { stripLocale } from "@/lib/i18n/config";
import { useI18n } from "@/lib/i18n/client";

type Props = {
  role: string | null;
};

const OPEN_DELAY = 90;
const CLOSE_DELAY = 180;

/*
 * Desktop navigation with the Services mega menu.
 * - The panel spans the header's content width (max-w-7xl), so it can never
 *   run off-screen whatever the language or window width. It is `fixed` inside
 *   the header, whose backdrop blur makes the header its containing block: the
 *   panel always opens right under the header, also while scrolled.
 * - Opens on hover (with a short delay so passing the mouse over doesn't
 *   flash it), on click, and with Enter/Space/ArrowDown from the keyboard.
 *   Closes on Escape (focus returns to the button), outside click, leaving
 *   with the mouse, and navigation.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export default function DesktopNav({ role }: Props) {
  const { L, locale } = useI18n();
  const { services } = getContent(locale);
  const pathname = usePathname();
  const current = stripLocale(pathname ?? "/");

  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const timer = useRef<number | null>(null);

  const clear = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
  };
  const later = (fn: () => void, ms: number) => {
    clear();
    timer.current = window.setTimeout(fn, ms);
  };
  const close = useCallback(() => {
    clear();
    setOpen(false);
  }, []);

  // Close on navigation.
  useEffect(() => close(), [pathname, close]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !trigger.current?.contains(t)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  useEffect(() => clear, []);

  // Hover intent only for a real mouse; touch laptops use the click.
  const hoverOpen = (e: React.PointerEvent) => e.pointerType === "mouse" && later(() => setOpen(true), OPEN_DELAY);
  const hoverClose = (e: React.PointerEvent) => e.pointerType === "mouse" && later(() => setOpen(false), CLOSE_DELAY);

  function onTriggerKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>("a")?.focus());
    }
  }

  // Arrow keys move between the links inside the panel.
  function onPanelKey(e: React.KeyboardEvent) {
    if (!["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const links = Array.from(panel.current?.querySelectorAll<HTMLElement>("a") ?? []);
    const i = links.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    e.preventDefault();
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
    links[(i + step + links.length) % links.length]?.focus();
  }

  const navClass = (href: string) =>
    `relative whitespace-nowrap rounded-xl px-2 py-2.5 text-sm font-medium transition-colors duration-200 xl:px-3.5 ${
      current === href || current.startsWith(`${href}/`)
        ? "text-neutral-950"
        : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950"
    }`;
  const servicesActive = current === "/services" || current.startsWith("/services/");

  return (
    <nav className="flex items-center gap-0.5" aria-label={L("Main", "প্রধান")}>
      <div onPointerEnter={hoverOpen} onPointerLeave={hoverClose}>
        <button
          ref={trigger}
          type="button"
          onClick={() => (open ? close() : setOpen(true))}
          onKeyDown={onTriggerKey}
          aria-expanded={open}
          aria-controls="services-menu"
          className={`flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2 py-2.5 text-sm font-medium transition-colors duration-200 xl:px-3.5 ${
            open ? "bg-neutral-100 text-neutral-950" : servicesActive ? "text-neutral-950 hover:bg-neutral-100" : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950"
          }`}
        >
          {L("Services", "সার্ভিস")}
          <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
      </div>

      <div
        id="services-menu"
        ref={panel}
        hidden={!open}
        onKeyDown={onPanelKey}
        className="pointer-events-none fixed inset-x-0 top-full z-50 pt-2"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div
            onPointerEnter={(e) => e.pointerType === "mouse" && clear()}
            onPointerLeave={hoverClose}
            className="pointer-events-auto grid animate-[menu-in_160ms_ease-out] grid-cols-[minmax(0,1fr)_272px] overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-[0_24px_60px_rgb(var(--c-black)/0.12)] xl:grid-cols-[minmax(0,1fr)_304px]">
            {/* Services */}
            <div className="p-3">
              <div className="flex items-baseline justify-between px-3 pb-2 pt-2">
                <p className="text-sm font-semibold text-neutral-950">{L("Services", "সার্ভিস")}</p>
                <p className="text-xs text-neutral-500">
                  {L("Websites, apps and social media, from plan to launch", "পরিকল্পনা থেকে লঞ্চ — ওয়েবসাইট, অ্যাপ ও সোশ্যাল মিডিয়া")}
                </p>
              </div>
              <ul className="grid grid-cols-2 gap-1">
                {services.map((service) => {
                  const href = `/services/${service.slug}`;
                  const active = current === href;
                  return (
                    <li key={service.slug}>
                      <Link
                        href={href}
                        onClick={close}
                        aria-current={active ? "page" : undefined}
                        className={`group flex h-full items-start gap-3.5 rounded-xl p-3 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-neutral-950/20 ${
                          active ? "bg-neutral-100" : "hover:bg-neutral-50 focus-visible:bg-neutral-50"
                        }`}
                      >
                        <span
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                            active ? "bg-neutral-950 text-white" : "bg-neutral-100 text-neutral-700 group-hover:bg-neutral-950 group-hover:text-white"
                          }`}
                        >
                          <ServiceIcon icon={service.icon} className="h-[18px] w-[18px]" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5 text-sm font-semibold leading-5 text-neutral-950">
                            <span className="truncate">{service.title}</span>
                            <ArrowUpRight
                              className="h-3.5 w-3.5 shrink-0 text-neutral-300 opacity-0 transition group-hover:-translate-y-px group-hover:translate-x-px group-hover:text-neutral-700 group-hover:opacity-100"
                              aria-hidden
                            />
                          </span>
                          <span className="mt-1 line-clamp-2 block text-xs leading-[18px] text-neutral-500">{service.short}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Side column */}
            <div className="flex flex-col gap-3 border-l border-neutral-100 bg-neutral-50/70 p-4">
              <Link
                href="/pricing"
                onClick={close}
                className="group relative flex flex-1 flex-col justify-between overflow-hidden rounded-xl bg-neutral-950 p-5 text-white outline-none transition hover:bg-neutral-800 focus-visible:ring-2 focus-visible:ring-neutral-950/30"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10">
                  <Sparkles className="h-4 w-4" aria-hidden />
                </span>
                <span className="mt-6 block">
                  <span className="block text-base font-semibold leading-6">{L("Not sure what you need?", "কী লাগবে নিশ্চিত নন?")}</span>
                  <span className="mt-1.5 block text-xs leading-5 text-neutral-400">
                    {L("Pick a plan and get a written, fixed quote within 24 hours.", "একটি প্ল্যান বেছে নিন, ২৪ ঘণ্টার মধ্যে লিখিত নির্দিষ্ট মূল্য পাবেন।")}
                  </span>
                  <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold">
                    {L("Get a quote", "মূল্য জানুন")}
                    <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden />
                  </span>
                </span>
              </Link>

              <Link
                href="/contact"
                onClick={close}
                className="group flex items-center gap-3 rounded-xl border border-neutral-200 bg-white p-3 outline-none transition hover:border-neutral-300 focus-visible:ring-2 focus-visible:ring-neutral-950/20"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-700">
                  <MessageSquareText className="h-4 w-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-neutral-950">{L("Something custom?", "কাস্টম কিছু?")}</span>
                  <span className="block truncate text-xs text-neutral-500">{L("Tell us what you want to build", "কী বানাতে চান, জানান")}</span>
                </span>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-neutral-400 transition group-hover:text-neutral-950" aria-hidden />
              </Link>

              <Link
                href="/services"
                onClick={close}
                className="group flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium text-neutral-700 outline-none transition hover:bg-white hover:text-neutral-950 focus-visible:bg-white"
              >
                {L("All services", "সব সার্ভিস")}
                <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden />
              </Link>
            </div>
          </div>
        </div>
      </div>

      <Link href="/projects" className={navClass("/projects")}>
        {L("Our Work", "আমাদের কাজ")}
      </Link>
      <Link href="/pricing" className={navClass("/pricing")}>
        {L("Pricing", "প্রাইসিং")}
      </Link>
      <Link href="/blog" className={navClass("/blog")}>
        {L("Blog", "ব্লগ")}
      </Link>
      <Link href="/about" className={navClass("/about")}>
        {L("About", "আমাদের সম্পর্কে")}
      </Link>
      <Link href="/contact" className={navClass("/contact")}>
        {L("Contact", "যোগাযোগ")}
      </Link>
    </nav>
  );
}
