import { Resend } from "resend";

import { site } from "@/lib/site";

/*
 * All site email goes through here (Resend).
 * - Sender shows as "Nirdeshona Web Development" whatever RESEND_FROM_EMAIL holds.
 * - Emails are written in English only.
 * - One branded layout (emailLayout) for every message. Styles are inline and
 *   built from tables, because email clients ignore stylesheets and CSS variables.
 */

let resend: Resend | null | undefined;

function getResend() {
  if (resend === undefined) {
    resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
  }
  return resend;
}

/** "Nirdeshona Web Development <noreply@…>": adds the display name when the env var is a bare address. */
export function fromAddress() {
  const configured = (process.env.RESEND_FROM_EMAIL || "noreply@web.nirdeshona.com").trim();
  return configured.includes("<") ? configured : `${site.legalName} <${configured}>`;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
}

// Brand palette (kept in sync with app/globals.css by hand).
const C = {
  page: "#f3f5f8",
  card: "#ffffff",
  border: "#e6e8ec",
  ink: "#0a0a0a",
  text: "#3f3f46",
  muted: "#71717a",
  faint: "#a1a1aa",
  sky: "#e0f2fe",
  skySoft: "#f0f9ff",
  skyInk: "#0369a1",
};
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export type EmailContent = {
  heading: string;
  body: string;
  cta?: { label: string; url: string };
  /** A one-time code, shown large in its own box. */
  code?: string;
  /** Inbox preview line (defaults to the start of the body). */
  preheader?: string;
  /** Small print under the button, e.g. why the email was sent. */
  footnote?: string;
};

export function emailLayout({ heading, body, cta, code, preheader, footnote }: EmailContent) {
  const host = site.url.replace(/^https?:\/\//, "");
  const preview = escapeHtml((preheader ?? body).replace(/\s+/g, " ").slice(0, 140));
  const paragraphs = body
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 16px;font-size:15px;line-height:24px;color:${C.text}">${escapeHtml(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
  const codeBox = code
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 20px"><tr><td align="center" style="background:${C.skySoft};border:1px solid ${C.sky};border-radius:16px;padding:22px 12px">
<div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:${C.skyInk};font-weight:600;margin-bottom:8px">Your code</div>
<div style="font-family:'SFMono-Regular',Menlo,Consolas,monospace;font-size:34px;line-height:40px;letter-spacing:10px;font-weight:700;color:${C.ink}">${escapeHtml(code)}</div>
</td></tr></table>`
    : "";
  const button = cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 4px"><tr><td style="border-radius:999px;background:${C.ink}">
<a href="${escapeHtml(cta.url)}" style="display:inline-block;padding:13px 26px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:999px">${escapeHtml(cta.label)}</a>
</td></tr></table>
<p style="margin:14px 0 0;font-size:12px;line-height:18px;color:${C.faint}">Button not working? Paste this link into your browser:<br><a href="${escapeHtml(cta.url)}" style="color:${C.muted};word-break:break-all">${escapeHtml(cta.url)}</a></p>`
    : "";
  const note = footnote
    ? `<p style="margin:20px 0 0;padding-top:16px;border-top:1px solid ${C.border};font-size:13px;line-height:20px;color:${C.muted}">${escapeHtml(footnote)}</p>`
    : "";

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${escapeHtml(heading)}</title></head>
<body style="margin:0;padding:0;background:${C.page};font-family:${FONT};-webkit-font-smoothing:antialiased">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${preview}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page}"><tr><td align="center" style="padding:32px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px">
<tr><td style="padding:0 6px 18px">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="width:36px;height:36px;background:${C.ink};border-radius:11px;text-align:center;vertical-align:middle;font-size:16px;font-weight:800;color:#ffffff;font-family:${FONT}">N</td>
    <td style="padding-left:12px;font-family:${FONT}"><div style="font-size:15px;font-weight:700;color:${C.ink};line-height:18px">${escapeHtml(site.legalName)}</div><div style="font-size:12px;color:${C.muted};line-height:16px">${escapeHtml(host)}</div></td>
  </tr></table>
</td></tr>
<tr><td style="background:${C.card};border:1px solid ${C.border};border-radius:24px;overflow:hidden">
  <div style="padding:34px 32px 32px;border-radius:24px;background:${C.card};background-image:linear-gradient(180deg,${C.sky} 0%,${C.skySoft} 60px,${C.card} 150px)">
    <h1 style="margin:0 0 18px;font-size:24px;line-height:31px;font-weight:700;letter-spacing:-.01em;color:${C.ink}">${escapeHtml(heading)}</h1>
    ${paragraphs}${codeBox}${button}${note}
  </div>
</td></tr>
<tr><td align="center" style="padding:22px 12px 0;font-size:12px;line-height:19px;color:${C.faint}">
  <a href="${site.url}" style="color:${C.muted};text-decoration:none">Website</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="${site.url}/en/projects" style="color:${C.muted};text-decoration:none">Our work</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="${site.url}/en/contact" style="color:${C.muted};text-decoration:none">Contact</a><br>
  ${escapeHtml(site.legalName)} · ${escapeHtml(site.location)}
</td></tr>
</table></td></tr></table>
</body></html>`;
}

function plainText({ heading, body, cta, code, footnote }: EmailContent) {
  return [heading, body, code ? `Your code: ${code}` : "", cta ? `${cta.label}: ${cta.url}` : "", footnote ?? "", `— ${site.legalName}, ${site.url}`]
    .filter(Boolean)
    .join("\n\n");
}

export async function sendEmail(args: EmailContent & { to: string | string[]; subject: string; replyTo?: string }) {
  const client = getResend();
  const recipients = (Array.isArray(args.to) ? args.to : [args.to]).filter(Boolean);
  if (!client || recipients.length === 0) return;

  try {
    await client.emails.send({
      from: fromAddress(),
      to: recipients,
      subject: args.subject,
      replyTo: args.replyTo,
      text: plainText(args),
      html: emailLayout(args),
    });
  } catch (error) {
    // Email is best-effort; never fail the user's action because of it.
    console.error("sendEmail failed", error);
  }
}

/** Like sendEmail, but reports the outcome — for emails an admin writes and needs to know were sent. */
export async function deliverEmail(
  args: EmailContent & { to: string; subject: string; replyTo?: string },
): Promise<{ ok: true; id: string | null } | { ok: false; error: string }> {
  const client = getResend();
  if (!client) return { ok: false, error: "Email isn't configured (RESEND_API_KEY is missing)." };
  try {
    const { data, error } = await client.emails.send({
      from: fromAddress(),
      to: [args.to],
      subject: args.subject,
      replyTo: args.replyTo,
      text: plainText(args),
      html: emailLayout(args),
    });
    if (error) return { ok: false, error: error.message || "The email provider rejected the message." };
    return { ok: true, id: data?.id ?? null };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Couldn't reach the email provider." };
  }
}
