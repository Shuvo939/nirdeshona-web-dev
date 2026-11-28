// Shared by the report dialog (client) and the server action / admin pages.

export const REPORT_TARGETS = ["post", "comment", "project", "user", "site"] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];

export const REPORT_REASONS = [
  "spam",
  "harassment",
  "hate",
  "violence",
  "sexual",
  "misinformation",
  "copyright",
  "privacy",
  "impersonation",
  "off_topic",
  "broken",
  "wrong_info",
  "other",
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REASON_LABEL: Record<ReportReason, { en: string; bn: string }> = {
  spam: { en: "Spam or advertising", bn: "স্প্যাম বা বিজ্ঞাপন" },
  harassment: { en: "Harassment or bullying", bn: "হয়রানি বা হেনস্তা" },
  hate: { en: "Hate speech", bn: "বিদ্বেষমূলক কথা" },
  violence: { en: "Violence or threats", bn: "সহিংসতা বা হুমকি" },
  sexual: { en: "Sexual or adult content", bn: "যৌন বা প্রাপ্তবয়স্ক বিষয়বস্তু" },
  misinformation: { en: "False or misleading information", bn: "ভুল বা বিভ্রান্তিকর তথ্য" },
  copyright: { en: "Copies someone else's work", bn: "অন্যের কাজ নকল" },
  privacy: { en: "Shares private information", bn: "ব্যক্তিগত তথ্য প্রকাশ" },
  impersonation: { en: "Pretends to be someone else", bn: "অন্য কারও পরিচয় ব্যবহার" },
  off_topic: { en: "Off-topic", bn: "অপ্রাসঙ্গিক" },
  broken: { en: "Something doesn't work", bn: "কিছু একটা কাজ করছে না" },
  wrong_info: { en: "Wrong or outdated information", bn: "ভুল বা পুরোনো তথ্য" },
  other: { en: "Something else", bn: "অন্য কিছু" },
};

/** Which reasons make sense for each kind of thing ("other" is always last). */
export const REASONS_FOR: Record<ReportTarget, ReportReason[]> = {
  post: ["misinformation", "wrong_info", "copyright", "hate", "spam", "other"],
  comment: ["spam", "harassment", "hate", "misinformation", "privacy", "off_topic", "other"],
  project: ["wrong_info", "broken", "copyright", "privacy", "other"],
  user: ["impersonation", "spam", "harassment", "hate", "sexual", "privacy", "other"],
  site: ["broken", "wrong_info", "privacy", "copyright", "other"],
};

export const TARGET_LABEL: Record<ReportTarget, { en: string; bn: string }> = {
  post: { en: "article", bn: "লেখা" },
  comment: { en: "comment", bn: "মন্তব্য" },
  project: { en: "project", bn: "প্রজেক্ট" },
  user: { en: "member", bn: "সদস্য" },
  site: { en: "website problem", bn: "ওয়েবসাইটের সমস্যা" },
};

export const DETAILS_MIN = 5;
export const DETAILS_MAX = 1000;
