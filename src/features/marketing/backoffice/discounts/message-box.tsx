import type { ReactNode, Ref } from "react";
import { cn } from "@/shared/utils/cn";
import { focusRing } from "../shared/token-classes";

export type Message = { kind: "success" | "error" | "info"; text: string };

const kindClass: Record<Message["kind"], string> = {
  success: "border-[var(--color-success)]",
  error: "border-[var(--color-error)]",
  info: "border-[var(--color-primary)]",
};

/**
 * One message box above the content (docs/DESIGN.md). The live region is always rendered, so
 * screen readers announce a message as soon as it appears; it can take the focus (tabIndex -1).
 */
export function MessageBox({
  message,
  children,
  ref,
}: {
  message: Message | null;
  children?: ReactNode;
  ref?: Ref<HTMLDivElement>;
}) {
  return (
    <div
      aria-live="polite"
      className={cn("rounded-[var(--radius)]", focusRing)}
      ref={ref}
      role="status"
      tabIndex={-1}
    >
      {message ? (
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-[var(--space-2)] rounded-[var(--radius)] border border-l-4 bg-[var(--color-surface)] p-[var(--space-3)] text-[var(--color-text)]",
            kindClass[message.kind],
          )}
          data-kind={message.kind}
        >
          <p>
            {message.kind === "error" ? (
              <span className="sr-only">Error: </span>
            ) : null}
            {message.text}
          </p>
          {children}
        </div>
      ) : null}
    </div>
  );
}
