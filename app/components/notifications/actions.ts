"use server";

import { getSessionUser } from "@/lib/auth/session";
import { markReadByLink } from "@/lib/notifications";

/** The viewer opened this page: its notifications (replies, reactions, ticket updates…) are read. */
export async function markNotificationsReadFor(link: string) {
  if (typeof link !== "string" || !link.startsWith("/") || link.startsWith("//") || link.length > 300) return 0;
  const user = await getSessionUser();
  if (!user) return 0;
  return markReadByLink(user.id, link.replace(/[?#].*$/, ""));
}
