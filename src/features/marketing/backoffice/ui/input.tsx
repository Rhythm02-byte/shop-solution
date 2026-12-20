import type { ComponentProps } from "react";
import { Input as SharedInput } from "@/shared/components/ui/input";
import { cn } from "@/shared/utils/cn";

export function Input({
  className,
  ...props
}: ComponentProps<typeof SharedInput>) {
  return (
    <SharedInput className={cn("min-w-0 shadow-none", className)} {...props} />
  );
}
