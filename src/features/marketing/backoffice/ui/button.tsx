import type { ComponentProps } from "react";
import { Button as SharedButton } from "@/shared/components/ui/button";
import { cn } from "@/shared/utils/cn";

/** Back-office buttons use the shared primitive with Marketing's existing flat styling. */
export function Button({
  className,
  type = "button",
  ...props
}: ComponentProps<typeof SharedButton>) {
  return (
    <SharedButton
      type={type}
      className={cn("gap-1.5 shadow-none", className)}
      {...props}
    />
  );
}
