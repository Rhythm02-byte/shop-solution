import { Badge } from "../ui/badge";
import { cn } from "@/shared/utils/cn";
import type { CampaignStatus, EmailKind } from "./campaign-client";
import { outboxTexts } from "./campaign-texts";

/** "YYYY-MM-DD HH:MM UTC", or the given fallback when there is no time. */
export function formatDateTime(iso: string | null | undefined, fallback = "—") {
  if (!iso) return fallback;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

const badge =
  "h-auto rounded-[var(--radius)] px-[var(--space-2)] py-[2px] text-sm font-semibold";

const statusLabel: Record<CampaignStatus, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  sent: "Sent",
};
const statusClass: Record<CampaignStatus, string> = {
  draft: "bg-[var(--color-muted)] text-[var(--color-primary-contrast)]",
  scheduled: "bg-[var(--color-primary)] text-[var(--color-primary-contrast)]",
  sent: "bg-[var(--color-success)] text-[var(--color-primary-contrast)]",
};

/** Status as a word, not only a colour (docs/DESIGN.md). */
export function CampaignStatusBadge({ status }: { status: CampaignStatus }) {
  return (
    <Badge className={cn(badge, statusClass[status])}>
      {statusLabel[status]}
    </Badge>
  );
}

export function EmailKindBadge({ kind }: { kind: EmailKind }) {
  return (
    <Badge
      className={cn(
        badge,
        kind === "campaign"
          ? "bg-[var(--color-primary)] text-[var(--color-primary-contrast)]"
          : "border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]",
      )}
    >
      {outboxTexts.kind[kind]}
    </Badge>
  );
}
