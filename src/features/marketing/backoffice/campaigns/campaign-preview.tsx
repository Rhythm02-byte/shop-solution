import { EmailFrame } from "../shared/email-frame";
import { campaignTexts } from "./campaign-texts";

/** The email as a subscriber will see it: subject plus the body in the sandboxed frame. */
export function CampaignPreview({
  subject,
  body,
}: {
  subject: string;
  body: string;
}) {
  return (
    <section
      aria-label="Preview"
      className="flex flex-col gap-[var(--space-2)]"
    >
      <h2 className="font-semibold">Preview</h2>
      <p>
        <span className="text-[var(--color-muted)]">Subject: </span>
        <span className="font-medium">{subject.trim() || "(no subject)"}</span>
      </p>
      <EmailFrame body={body} title="Email preview" />
      <p className="text-sm text-[var(--color-muted)]">
        {campaignTexts.previewNote}
      </p>
    </section>
  );
}
