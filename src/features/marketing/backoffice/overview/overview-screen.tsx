"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/shared/utils/cn";
import { loginUrl } from "../campaigns/campaign-client";
import { formatDateTime } from "../campaigns/campaign-format";
import { formatMoney } from "../campaigns/report-format";
import { useRefetchOnVisible } from "../campaigns/use-refetch-on-visible";
import { MessageBox } from "../discounts/message-box";
import {
  pageHeading,
  pageText,
  secondaryButton,
} from "../shared/token-classes";
import { Button } from "../ui/button";
import { fetchKpis, type Kpis } from "./overview-client";

type ScreenState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "forbidden" }
  | { status: "ready"; kpis: Kpis };

const tiles = (kpis: Kpis) => [
  {
    label: "Active codes",
    note: "Usable now",
    value: String(kpis.activeCodes),
    href: "/marketing/codes",
  },
  {
    label: "Code redemptions",
    note: "Last 7 days",
    value: String(kpis.redemptionsLast7Days),
    href: "/marketing/codes",
  },
  {
    label: "Confirmed subscribers",
    note: "Now",
    value: String(kpis.confirmedSubscribers),
    href: "/marketing/subscribers",
  },
  {
    label: "Campaign revenue",
    note: "Last 30 days",
    value: formatMoney(kpis.campaignRevenueLast30Days, kpis.currency),
    href: "/marketing/reports",
  },
];

/** MAR-31: the numbers of GET /kpis, exactly as Admin gets them. */
export function OverviewScreen() {
  const router = useRouter();
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState<ScreenState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    fetchKpis().then((result) => {
      if (cancelled) return;
      if (result.ok) setState({ status: "ready", kpis: result.data });
      else if (result.error.kind === "unauthorized")
        router.push(loginUrl("/marketing"));
      else if (result.error.kind === "forbidden")
        setState({ status: "forbidden" });
      else setState({ status: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [reloadKey, router]);

  useRefetchOnVisible(
    () => setReloadKey((key) => key + 1),
    state.status === "ready",
  );

  const message =
    state.status === "forbidden"
      ? {
          kind: "error" as const,
          text: "You do not have permission to view Marketing's numbers.",
        }
      : state.status === "error"
        ? {
            kind: "error" as const,
            text: "The marketing service is not available. Please try again later.",
          }
        : null;

  return (
    <section
      className={cn(
        pageText,
        "mx-auto flex w-full max-w-[1200px] flex-col gap-[var(--space-3)] p-[var(--space-4)]",
      )}
    >
      <h1 className={pageHeading}>Overview</h1>
      <MessageBox message={message}>
        {state.status === "error" ? (
          <Button
            className={secondaryButton}
            onClick={() => {
              setState({ status: "loading" });
              setReloadKey((key) => key + 1);
            }}
            type="button"
          >
            Try again
          </Button>
        ) : null}
      </MessageBox>
      {state.status === "loading" ? <p>Loading numbers …</p> : null}
      {state.status === "ready" ? (
        <>
          <ul className="grid gap-[var(--space-3)] sm:grid-cols-2 lg:grid-cols-4">
            {tiles(state.kpis).map((tile) => (
              <li key={tile.label}>
                <Link
                  className="block h-full rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)] p-[var(--space-3)] hover:border-[var(--color-primary)]"
                  href={tile.href}
                >
                  <span className="block text-sm text-[var(--color-muted)]">
                    {tile.label}
                  </span>
                  <span className="mt-[var(--space-1)] block text-2xl font-semibold">
                    {tile.value}
                  </span>
                  <span className="mt-[var(--space-1)] block text-sm text-[var(--color-muted)]">
                    {tile.note}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="text-sm">
            Campaign revenue counts orders credited to a campaign; cancelled
            orders and orders with a rejected payment are left out. As of{" "}
            {formatDateTime(state.kpis.generatedAt)}.
          </p>
        </>
      ) : null}
    </section>
  );
}
