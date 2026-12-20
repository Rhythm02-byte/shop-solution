import {
  escapeHtml,
  renderLinkedText,
} from "../backoffice/shared/email-content-lib";

const HEADER = "Marketing newsletter";
const FOOTER = "The Marketing team";

/** Both email alternatives share the same content and recipient-specific unsubscribe link. */
export function renderEmailTemplate({
  subject,
  content,
  unsubscribeUrl,
}: {
  subject: string;
  content: string[];
  unsubscribeUrl: string;
}) {
  const unsubscribe = `If you no longer want newsletter emails, you can unsubscribe.\nUnsubscribe: ${unsubscribeUrl}`;
  const body = [HEADER, subject, ...content, FOOTER, unsubscribe].join("\n\n");
  const htmlBody = [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`,
    '<base target="_blank"></head>',
    '<body style="margin:0;padding:16px;background:#f4f6f5;font:15px/1.6 Arial,sans-serif;color:#1f2937">',
    '<div style="max-width:600px;margin:auto;background:#fff;border:1px solid #dce5df;border-radius:8px;overflow:hidden">',
    `<header style="padding:18px 24px;background:#005b45;color:white;font-size:20px;font-weight:bold">${HEADER}</header>`,
    '<main style="padding:24px;overflow-wrap:anywhere">',
    `<h1 style="font-size:22px;margin:0 0 16px">${escapeHtml(subject)}</h1>`,
    ...content.map(
      (paragraph) =>
        `<p style="white-space:pre-wrap;margin:0 0 16px">${renderLinkedText(paragraph)}</p>`,
    ),
    "</main>",
    '<footer style="background:#edf5f1;padding:20px 24px;overflow-wrap:anywhere">',
    `<p style="margin:0 0 12px;font-weight:bold">${FOOTER}</p>`,
    `<div style="white-space:pre-wrap;font-size:13px;border-top:1px solid #cbd9d0;padding-top:12px">${renderLinkedText(unsubscribe)}</div>`,
    "</footer></div></body></html>",
  ].join("");
  return { subject, body, htmlBody };
}
