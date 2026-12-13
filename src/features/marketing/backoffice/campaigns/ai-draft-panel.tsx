"use client";

import { useState } from "react";
import { Button } from "../ui/button";
import { Label } from "../ui/label";
import { inputBox, secondaryButton } from "../shared/token-classes";
import { MessageBox, type Message } from "../discounts/message-box";
import { cn } from "@/shared/utils/cn";
import {
  CAMPAIGN_BRIEF_MAX_LENGTH,
  type CampaignDraftSuggestion,
} from "./campaign-draft.schema";
import { generateCampaignDraft } from "./campaign-client";

export function AiDraftPanel({
  onApply,
  disabled = false,
}: {
  onApply: (suggestion: CampaignDraftSuggestion) => void;
  disabled?: boolean;
}) {
  const [brief, setBrief] = useState("");
  const [suggestion, setSuggestion] = useState<CampaignDraftSuggestion | null>(
    null,
  );
  const [generating, setGenerating] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  async function generate() {
    if (generating || disabled || !brief.trim()) return;
    setGenerating(true);
    setSuggestion(null);
    setMessage(null);
    const result = await generateCampaignDraft(brief.trim());
    setGenerating(false);
    if (result.ok) setSuggestion(result.data);
    else
      setMessage({
        kind: "error",
        text: "AI drafting is unavailable. You can continue writing manually.",
      });
  }

  return (
    <details className="rounded-[var(--radius)] border border-[var(--color-border)] p-[var(--space-3)]">
      <summary className="cursor-pointer font-medium">Draft with AI</summary>
      <div className="mt-[var(--space-2)] flex flex-col gap-[var(--space-2)]">
        <Label htmlFor="campaign-ai-brief">Campaign brief</Label>
        <textarea
          id="campaign-ai-brief"
          aria-describedby="campaign-ai-brief-hint"
          className={cn(inputBox, "min-h-24")}
          maxLength={CAMPAIGN_BRIEF_MAX_LENGTH}
          placeholder="Describe the offer, audience and tone."
          value={brief}
          onChange={(event) => {
            setBrief(event.target.value);
            setSuggestion(null);
          }}
          disabled={generating || disabled}
        />
        <p
          id="campaign-ai-brief-hint"
          className="text-sm text-[var(--color-muted)]"
        >
          The brief is sent to the configured AI provider. Do not include
          personal data or secrets.
        </p>
        <div>
          <Button
            className={secondaryButton}
            type="button"
            disabled={disabled || generating || !brief.trim()}
            onClick={generate}
          >
            {generating ? "Generating …" : "Generate suggestion"}
          </Button>
        </div>
        <MessageBox message={message} />
        {suggestion ? (
          <section
            aria-label="Suggested copy"
            className="flex flex-col gap-[var(--space-2)] rounded-[var(--radius)] border border-[var(--color-border)] p-[var(--space-3)]"
          >
            <h2 className="font-medium">Suggested subject</h2>
            <p className="break-words">{suggestion.subject}</p>
            <h2 className="font-medium">Suggested email text</h2>
            <p className="whitespace-pre-wrap break-words">{suggestion.body}</p>
            <p className="text-sm text-[var(--color-muted)]">
              Using this suggestion replaces the current subject and email text.
            </p>
            <div className="flex flex-wrap gap-[var(--space-2)]">
              <Button
                className={secondaryButton}
                type="button"
                disabled={disabled}
                onClick={() => {
                  onApply(suggestion);
                  setSuggestion(null);
                }}
              >
                Use suggestion
              </Button>
              <Button
                className={secondaryButton}
                type="button"
                onClick={() => setSuggestion(null)}
              >
                Dismiss
              </Button>
            </div>
          </section>
        ) : null}
      </div>
    </details>
  );
}
