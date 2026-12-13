// Email body input (campaign drafts and legacy Outbox emails) is plain text from users. It
// are never trusted as HTML: every character is escaped and only http(s) addresses become links.
// The result is shown in a sandboxed iframe (email-frame.tsx), never in our own page.

const URL_PATTERN = /https?:\/\/[^\s<>"'`]+/g;
const TRAILING_PUNCTUATION = /[.,;:!?)\]}]+$/;

type Part = { kind: "text"; text: string } | { kind: "link"; url: string };

function splitBody(body: string): Part[] {
  const parts: Part[] = [];
  let last = 0;
  for (const match of body.matchAll(URL_PATTERN)) {
    const raw = match[0];
    const url = raw.replace(TRAILING_PUNCTUATION, "");
    const start = match.index;
    if (start > last)
      parts.push({ kind: "text", text: body.slice(last, start) });
    parts.push({ kind: "link", url });
    last = start + url.length;
  }
  if (last < body.length) parts.push({ kind: "text", text: body.slice(last) });
  return parts;
}

export function escapeHtml(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * The whole document for the iframe's srcDoc: escaped text, http(s) links, `<base target="_blank">`
 * so links open in a new tab, and a CSP that forbids scripts even if the sandbox were changed.
 */
export function renderLinkedText(body: string) {
  return splitBody(body)
    .map((part) =>
      part.kind === "text"
        ? escapeHtml(part.text)
        : `<a href="${escapeHtml(part.url)}" rel="noopener noreferrer">${escapeHtml(part.url)}</a>`,
    )
    .join("");
}

export function buildEmailDocument(body: string) {
  const content = renderLinkedText(body);
  return [
    "<!doctype html>",
    '<html><head><meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`,
    '<base target="_blank">',
    "<style>body{margin:16px;font:15px/1.5 system-ui,sans-serif;color:#1f2937}",
    "pre{margin:0;white-space:pre-wrap;word-break:break-word;font:inherit}a{color:#047857}</style>",
    `</head><body><pre>${content}</pre></body></html>`,
  ].join("");
}

export type EmailLink = { url: string; label: string };

function labelFor(url: string) {
  let pathname = "";
  try {
    pathname = new URL(url).pathname;
  } catch {
    return "Link";
  }
  // Paths from MAR-11 (tracking) and MAR-14 (newsletter.email.ts).
  if (pathname.startsWith("/m/c/")) return "Tracked shop link";
  if (pathname.endsWith("/newsletter/unsubscribe")) return "Unsubscribe";
  if (pathname.endsWith("/newsletter/confirm")) return "Confirm subscription";
  return "Link";
}

/** The http(s) links in a body, in order, without duplicates ("Links in this email"). */
export function extractLinks(body: string): EmailLink[] {
  const seen = new Set<string>();
  const links: EmailLink[] = [];
  for (const part of splitBody(body)) {
    if (part.kind !== "link" || seen.has(part.url)) continue;
    seen.add(part.url);
    links.push({ url: part.url, label: labelFor(part.url) });
  }
  return links;
}
