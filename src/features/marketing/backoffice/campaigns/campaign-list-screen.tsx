"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "../ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import {
  inputBox,
  pageHeading,
  pageText,
  primaryButton,
  secondaryButton,
} from "../shared/token-classes";
import { MessageBox } from "../discounts/message-box";
import { cn } from "@/shared/utils/cn";
import {
  fetchCampaigns,
  loginUrl,
  type CampaignStatus,
  type CampaignSummary,
} from "./campaign-client";
import { CampaignStatusBadge, formatDateTime } from "./campaign-format";
import { campaignTexts as texts } from "./campaign-texts";
import { useRefetchOnVisible } from "./use-refetch-on-visible";

type ListState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "forbidden" }
  | { status: "ready"; campaigns: CampaignSummary[] };

type Filter = CampaignStatus | "all";

const LIST_PATH = "/marketing/campaigns";

export function CampaignListScreen() {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState<ListState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    fetchCampaigns(filter).then((result) => {
      if (cancelled) return;
      if (result.ok) setState({ status: "ready", campaigns: result.data });
      else if (result.error.kind === "unauthorized")
        router.push(loginUrl(LIST_PATH));
      else if (result.error.kind === "forbidden")
        setState({ status: "forbidden" });
      else setState({ status: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [filter, reloadKey, router]);

  useRefetchOnVisible(
    () => setReloadKey((key) => key + 1),
    state.status !== "forbidden",
  );

  function changeFilter(next: Filter) {
    setState({ status: "loading" });
    setFilter(next);
  }

  function retry() {
    setState({ status: "loading" });
    setReloadKey((key) => key + 1);
  }

  const forbidden = state.status === "forbidden";
  const message = forbidden
    ? { kind: "error" as const, text: texts.forbidden }
    : state.status === "error"
      ? { kind: "error" as const, text: texts.unavailable }
      : null;

  return (
    <section
      className={cn(
        pageText,
        "mx-auto flex w-full max-w-[960px] flex-col gap-[var(--space-3)] p-[var(--space-4)]",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-[var(--space-3)]">
        <h1 className={pageHeading}>{texts.heading}</h1>
        {forbidden ? null : (
          <Link
            className={cn(primaryButton, "inline-flex items-center")}
            href="/marketing/campaigns/new"
          >
            New campaign
          </Link>
        )}
      </div>

      <MessageBox message={message}>
        {state.status === "error" ? (
          <Button className={secondaryButton} onClick={retry} type="button">
            Try again
          </Button>
        ) : null}
      </MessageBox>

      {forbidden ? null : (
        <div className="flex items-center gap-[var(--space-2)]">
          <label className="font-medium" htmlFor="campaign-filter">
            Show
          </label>
          <select
            className={cn(inputBox, "w-auto")}
            id="campaign-filter"
            onChange={(event) => changeFilter(event.target.value as Filter)}
            value={filter}
          >
            <option value="all">All campaigns</option>
            <option value="draft">Draft</option>
            <option value="scheduled">Scheduled</option>
            <option value="sent">Sent</option>
          </select>
        </div>
      )}

      {state.status === "loading" ? <p>{texts.loading}</p> : null}

      {state.status === "ready" && state.campaigns.length === 0 ? (
        <p>{filter === "all" ? texts.empty : texts.emptyFiltered}</p>
      ) : null}

      {state.status === "ready" && state.campaigns.length > 0 ? (
        <Table className="text-[length:var(--font-size-body)]">
          <TableHeader>
            <TableRow className="border-[var(--color-border)] hover:bg-transparent">
              {[
                "Name",
                "Subject",
                "Status",
                "Scheduled for",
                "Sent",
                "Recipients",
              ].map((title) => (
                <TableHead
                  className="px-[var(--space-2)] font-semibold text-[var(--color-text)]"
                  key={title}
                  scope="col"
                >
                  {title}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {state.campaigns.map((campaign) => (
              <TableRow
                className="cursor-pointer border-[var(--color-border)] hover:bg-[var(--color-surface)]"
                key={campaign.id}
                onClick={() =>
                  router.push(`/marketing/campaigns/${campaign.id}`)
                }
              >
                <TableCell className="px-[var(--space-2)] font-semibold">
                  <Link
                    className="text-[var(--color-primary)] underline-offset-2 hover:underline"
                    href={`/marketing/campaigns/${campaign.id}`}
                    onClick={(event) => event.stopPropagation()}
                  >
                    {campaign.name}
                  </Link>
                </TableCell>
                <TableCell className="max-w-64 truncate px-[var(--space-2)]">
                  {campaign.subject}
                </TableCell>
                <TableCell className="px-[var(--space-2)]">
                  <CampaignStatusBadge status={campaign.status} />
                </TableCell>
                <TableCell className="px-[var(--space-2)]">
                  {formatDateTime(campaign.scheduledAt ?? null, "—")}
                </TableCell>
                <TableCell className="px-[var(--space-2)]">
                  {formatDateTime(campaign.sentAt, "Not sent")}
                </TableCell>
                <TableCell className="px-[var(--space-2)]">
                  {campaign.status === "sent" ? campaign.recipientCount : "—"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : null}
    </section>
  );
}
