"use client";

import { useRef } from "react";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "../ui/dialog";
import {
  pageText,
  primaryButton,
  secondaryButton,
} from "../shared/token-classes";
import { cn } from "@/shared/utils/cn";
import { campaignTexts as texts } from "./campaign-texts";

export type RecipientCount =
  | { status: "loading" }
  | { status: "ready"; count: number }
  | { status: "error" };

type Props = {
  open: boolean;
  name: string;
  subject: string;
  recipients: RecipientCount;
  submitting: boolean;
  error: string | null;
  /** Sending is no longer possible (already sent): only "Close" is left. */
  blocked: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function SendCampaignDialog({
  open,
  name,
  subject,
  recipients,
  submitting,
  error,
  blocked,
  onCancel,
  onConfirm,
}: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const noRecipients = recipients.status === "ready" && recipients.count === 0;
  const canSend =
    recipients.status === "ready" &&
    recipients.count > 0 &&
    !submitting &&
    !blocked;

  return (
    <Dialog
      onOpenChange={(next) => {
        if (!next && !submitting) onCancel();
      }}
      open={open}
    >
      <DialogContent
        className={cn(
          pageText,
          "gap-[var(--space-3)] rounded-[var(--radius)] bg-[var(--color-background)] p-[var(--space-4)] ring-[var(--color-border)] sm:max-w-md",
        )}
        initialFocus={cancelRef}
        showCloseButton={false}
      >
        <DialogTitle className="text-[length:var(--font-size-heading)] font-semibold leading-tight">
          {texts.confirmTitle(name)}
        </DialogTitle>
        <DialogDescription className="flex flex-col gap-[var(--space-2)] text-[length:var(--font-size-body)] text-[var(--color-text)]">
          <p>
            <span className="text-[var(--color-muted)]">Subject: </span>
            {subject}
          </p>
          <p data-testid="recipient-text">
            {recipients.status === "loading" ? texts.countLoading : null}
            {recipients.status === "error" ? texts.countUnavailable : null}
            {noRecipients ? texts.noRecipients : null}
            {recipients.status === "ready" && recipients.count > 0
              ? texts.confirmCount(recipients.count)
              : null}
          </p>
        </DialogDescription>
        <div aria-live="assertive" role="alert">
          {error ? (
            <p className="rounded-[var(--radius)] border border-l-4 border-[var(--color-error)] bg-[var(--color-surface)] p-[var(--space-3)]">
              <span className="sr-only">Error: </span>
              {error}
            </p>
          ) : null}
        </div>
        <DialogFooter className="mx-0 mb-0 flex-row justify-end gap-[var(--space-2)] border-0 bg-transparent p-0">
          <Button
            className={secondaryButton}
            disabled={submitting}
            onClick={onCancel}
            ref={cancelRef}
            type="button"
          >
            {blocked ? "Close" : "Cancel"}
          </Button>
          {blocked ? null : (
            <Button
              className={primaryButton}
              disabled={!canSend}
              onClick={onConfirm}
              type="button"
            >
              {submitting ? "Sending …" : "Send campaign"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
