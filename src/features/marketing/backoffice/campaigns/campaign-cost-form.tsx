"use client";

import { useState, type FormEvent } from "react";
import { cn } from "@/shared/utils/cn";
import { inputBox, secondaryButton } from "../shared/token-classes";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import type { ApiFailure } from "./campaign-client";
import { saveCampaignCost, type CampaignReport } from "./report-client";
import { parseCost } from "./report-format";
import { reportTexts as texts } from "./report-texts";

/** MAR-43: enter, change or clear what the campaign cost. The API checks the amount again. */
export function CampaignCostForm({
  report,
  onSaved,
  onFailure,
}: {
  report: CampaignReport;
  onSaved: (report: CampaignReport) => void;
  /** A lost login or a missing campaign is the page's business, not the field's. */
  onFailure: (error: ApiFailure) => void;
}) {
  const [value, setValue] = useState(report.cost?.toFixed(2) ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaved(false);
    const cost = parseCost(value);
    if (cost === undefined) return setError(texts.cost.invalid);
    setError(null);
    setSaving(true);
    const result = await saveCampaignCost(report.campaignId, cost);
    setSaving(false);
    if (result.ok) {
      setValue(result.data.cost?.toFixed(2) ?? "");
      setSaved(true);
      onSaved(result.data);
    } else if (result.error.kind === "invalid")
      setError(result.error.fieldErrors.cost?.[0] ?? texts.cost.invalid);
    else if (result.error.kind === "forbidden") setError(texts.cost.forbidden);
    else if (result.error.kind === "unavailable") setError(texts.unavailable);
    else onFailure(result.error);
  }

  return (
    <form
      className="flex flex-col gap-[var(--space-1)]"
      noValidate
      onSubmit={submit}
    >
      <Label htmlFor="campaign-cost">{texts.cost.label}</Label>
      <p className="text-sm text-[var(--color-muted)]" id="campaign-cost-hint">
        {texts.cost.hint}
      </p>
      <div className="flex flex-wrap items-center gap-[var(--space-2)]">
        <Input
          aria-describedby={
            error
              ? "campaign-cost-hint campaign-cost-error"
              : "campaign-cost-hint"
          }
          aria-invalid={error ? true : undefined}
          className={cn(inputBox, "w-40")}
          id="campaign-cost"
          inputMode="decimal"
          name="cost"
          onChange={(event) => {
            setValue(event.target.value);
            setSaved(false);
          }}
          value={value}
        />
        <Button className={secondaryButton} disabled={saving} type="submit">
          {saving ? "Saving …" : "Save cost"}
        </Button>
        <span aria-live="polite" className="text-sm">
          {saved ? texts.cost.saved : null}
        </span>
      </div>
      {error ? (
        <p
          className="text-sm text-[var(--color-error)]"
          id="campaign-cost-error"
          role="alert"
        >
          {error}
        </p>
      ) : null}
    </form>
  );
}
