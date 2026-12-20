"use client";

import type { ComponentProps } from "react";
import { Label as SharedLabel } from "@/shared/components/ui/label";
import { cn } from "@/shared/utils/cn";

function Label({ className, ...props }: ComponentProps<typeof SharedLabel>) {
  return (
    <SharedLabel
      className={cn(
        "flex items-center gap-2 select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export { Label };
