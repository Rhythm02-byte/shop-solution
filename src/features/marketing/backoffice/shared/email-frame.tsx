import { buildEmailDocument, extractLinks } from "./email-content";

// Sandbox rule (MODULE.md): user-written email bodies are only ever shown inside this iframe.
// No allow-scripts and no allow-same-origin: the content cannot run code or read our page.
// allow-popups(-to-escape-sandbox) lets its links open normally in a new tab.
export const EMAIL_SANDBOX = "allow-popups allow-popups-to-escape-sandbox";

export function EmailFrame({
  body,
  title,
  htmlBody,
}: {
  body: string;
  title: string;
  htmlBody?: string | null;
}) {
  return (
    <iframe
      className="h-96 w-full resize-y rounded-[var(--radius)] border border-[var(--color-border)] bg-white"
      referrerPolicy="no-referrer"
      sandbox={EMAIL_SANDBOX}
      srcDoc={htmlBody ?? buildEmailDocument(body)}
      title={title}
    />
  );
}

/** The links of the body as normal anchors, so they work even if the iframe is blocked. */
export function EmailLinks({ body }: { body: string }) {
  const links = extractLinks(body);
  return (
    <section
      aria-labelledby="email-links-heading"
      className="flex flex-col gap-[var(--space-1)]"
    >
      <h2 className="font-semibold" id="email-links-heading">
        Links in this email
      </h2>
      {links.length === 0 ? (
        <p className="text-sm text-[var(--color-muted)]">No links.</p>
      ) : (
        <ul className="flex flex-col gap-[var(--space-1)]">
          {links.map((link) => (
            <li
              className="flex flex-col sm:flex-row sm:gap-[var(--space-2)]"
              key={link.url}
            >
              <span className="font-medium sm:w-48 sm:shrink-0">
                {link.label}
              </span>
              <a
                className="break-all text-[var(--color-primary)] underline underline-offset-2"
                href={link.url}
                rel="noopener noreferrer"
                target="_blank"
              >
                {link.url}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
