"use client";

import { useEffect } from "react";

import { markNotificationsReadFor } from "./actions";
import { announceNotificationsChanged } from "./notification-sync";

/** Drop on a page: when a signed-in viewer opens it, its notifications count as read. */
export default function MarkReadOnView({ link, enabled = true }: { link: string; enabled?: boolean }) {
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void markNotificationsReadFor(link)
      .then((n) => {
        if (!cancelled && n > 0) announceNotificationsChanged();
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [link, enabled]);
  return null;
}
