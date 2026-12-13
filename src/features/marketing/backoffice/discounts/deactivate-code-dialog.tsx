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

type Props = {
  code: string | null;
  open: boolean;
  submitting: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
  /** Where the focus goes once the dialog has closed. */
  finalFocus: () => HTMLElement | null;
};

export function DeactivateCodeDialog({
  code,
  open,
  submitting,
  error,
  onCancel,
  onConfirm,
  finalFocus,
}: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);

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
        finalFocus={() => finalFocus() ?? true}
        initialFocus={cancelRef}
        showCloseButton={false}
      >
        <DialogTitle className="text-[length:var(--font-size-heading)] font-semibold leading-tight">
          Deactivate {code}?
        </DialogTitle>
        <DialogDescription className="text-[length:var(--font-size-body)] text-[var(--color-text)]">
          Customers can no longer use this code. This cannot be undone.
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
            onClick={onCancel}
            ref={cancelRef}
            type="button"
          >
            Cancel
          </Button>
          <Button
            className={primaryButton}
            disabled={submitting}
            onClick={onConfirm}
            type="button"
          >
            {submitting ? "Deactivating …" : "Deactivate"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
