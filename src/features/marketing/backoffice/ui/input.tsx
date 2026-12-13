import type { ComponentProps } from "react";
import { cn } from "@/shared/utils/cn";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn("w-full min-w-0 border px-2.5 py-1", className)}
      {...props}
    />
  );
}
