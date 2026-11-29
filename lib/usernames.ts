/**
 * Usernames for public profiles (/members/<username>).
 * Shared by the profile form (live check) and the server action.
 */

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 30;

const FORMAT = /^[a-z0-9][a-z0-9._]{1,28}[a-z0-9]$/;

/** Exact names nobody can take: site routes, roles, system and support words. */
const RESERVED = new Set(
  `
  about account accounts activity admin administrator admins ads affiliate ai analytics anonymous api app apps archive assets auth
  billing blog blogs bot bots brand bug bugs cart careers category ceo checkout client clients cms community company contact
  contacts cookie cookies copyright cron css dashboard data dev developer developers docs domain download downloads edit editor
  email emails en bn errors events explore faq feed feedback files follow followers following forum guest guests help home
  hostmaster info insights invite invoice invoices jobs js json legal login logout mail manager marketing me media member
  members mention mentions messages mod moderator moderators my new news newsletter noreply no_reply nobody notification
  notifications null official offers order orders owner page pages partner partners password payment payments plans
  portfolio post postmaster posts press pricing privacy profile profiles project projects quote quotes register report
  reports reset root rss sales search security server service services session settings setup shop signin signout signup
  site sitemap staff static stats status store superuser support sysadmin system team teams terms test tester tickets
  trash undefined update upload uploads user username users verify webmaster website welcome www you
  nirdeshona nirdeshonaweb nirdeshona.web nirdeshona_web
`
    .split(/\s+/)
    .filter(Boolean),
);

/** Fragments that would let someone pose as the team. Staff may still use them. */
const STAFF_ONLY_PARTS = ["nirdeshona", "admin", "official", "support", "moderator", "staff", "verified", "helpdesk"];

export type UsernameProblem = "short" | "long" | "format" | "reserved" | "staff_only";

/** Lower-cases and trims what the person typed (a leading @ is ignored). */
export function normalizeUsername(input: string) {
  return input.trim().replace(/^@+/, "").toLowerCase();
}

export function usernameProblem(name: string, { isStaff = false } = {}): UsernameProblem | null {
  if (name.length < USERNAME_MIN) return "short";
  if (name.length > USERNAME_MAX) return "long";
  if (!FORMAT.test(name) || /[._]{2}/.test(name)) return "format";
  // Would look like a file to the site (and to browsers): rahim.png, me.js …
  if (/\.(svg|png|jpe?g|gif|webp|avif|ico|xml|txt|js|css|json|map|html?|php|pdf|zip)$/.test(name)) return "format";
  if (RESERVED.has(name) || RESERVED.has(name.replace(/[._]/g, ""))) return isStaff ? null : "reserved";
  if (!isStaff && STAFF_ONLY_PARTS.some((p) => name.replace(/[._]/g, "").includes(p))) return "staff_only";
  return null;
}

export const USERNAME_MESSAGE: Record<UsernameProblem | "taken", { en: string; bn: string }> = {
  short: { en: `Use at least ${USERNAME_MIN} characters.`, bn: `কমপক্ষে ${USERNAME_MIN}টি অক্ষর দিন।` },
  long: { en: `Use ${USERNAME_MAX} characters or fewer.`, bn: `সর্বোচ্চ ${USERNAME_MAX}টি অক্ষর।` },
  format: {
    en: "Use English letters, numbers, dots and underscores — start and end with a letter or number.",
    bn: "ইংরেজি অক্ষর, সংখ্যা, ডট ও আন্ডারস্কোর ব্যবহার করুন — শুরু ও শেষে অক্ষর বা সংখ্যা থাকবে।",
  },
  reserved: { en: "This username is reserved.", bn: "এই ইউজারনেমটি সংরক্ষিত।" },
  staff_only: { en: "This username is reserved for the Nirdeshona team.", bn: "এই ইউজারনেম শুধু নির্দেশনা টিমের জন্য।" },
  taken: { en: "This username is already taken.", bn: "এই ইউজারনেমটি আগেই নেওয়া হয়েছে।" },
};

/** Public profile path: the username when set, otherwise the id. */
export function memberPath(id: string, username?: string | null) {
  return `/members/${username || id}`;
}
