"use client";

/*
 * Keeps every notification badge and list in step: in this tab (a window
 * event) and in other open tabs (BroadcastChannel).
 */
const EVENT = "nw:notifications-changed";
let channel: BroadcastChannel | null = null;

function getChannel() {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return null;
  return (channel ??= new BroadcastChannel("nw-notifications"));
}

export function announceNotificationsChanged() {
  window.dispatchEvent(new Event(EVENT));
  getChannel()?.postMessage("changed");
}

export function onNotificationsChanged(fn: () => void) {
  const bc = getChannel();
  const onMessage = () => fn();
  window.addEventListener(EVENT, fn);
  bc?.addEventListener("message", onMessage);
  return () => {
    window.removeEventListener(EVENT, fn);
    bc?.removeEventListener("message", onMessage);
  };
}
