"use client";

import { Button } from "../ui/button";
import { secondaryButton } from "../shared/token-classes";
import { cn } from "@/shared/utils/cn";

// "Pages" in docs/ui-spec.md (S1 and S4): 20 rows per page, "Previous", "Page {n}", "Next".
export const PAGE_SIZE = 20;

/** Query values for one page: one row more than shown, so the page knows a next page exists. */
export function pageQuery(page: number) {
  return {
    limit: String(PAGE_SIZE + 1),
    offset: String(PAGE_SIZE * (page - 1)),
  };
}

/** Splits the answer into the rows to show and whether a next page exists. */
export function splitPage<T>(rows: T[]) {
  return { rows: rows.slice(0, PAGE_SIZE), hasNext: rows.length > PAGE_SIZE };
}

type ListPagesProps = {
  page: number;
  hasNext: boolean;
  onChange: (page: number) => void;
};

export function ListPages({ page, hasNext, onChange }: ListPagesProps) {
  if (page === 1 && !hasNext) return null;
  const button = cn(secondaryButton, "min-h-9 py-[var(--space-1)]");
  return (
    <nav aria-label="Pages" className="flex items-center gap-[var(--space-2)]">
      {page > 1 ? (
        <Button
          className={button}
          onClick={() => onChange(page - 1)}
          type="button"
        >
          Previous
        </Button>
      ) : null}
      <span>Page {page}</span>
      {hasNext ? (
        <Button
          className={button}
          onClick={() => onChange(page + 1)}
          type="button"
        >
          Next
        </Button>
      ) : null}
    </nav>
  );
}
