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
  pageHeading,
  pageText,
  secondaryButton,
} from "../shared/token-classes";
import { MessageBox } from "../discounts/message-box";
import { cn } from "@/shared/utils/cn";
import { loginUrl } from "./campaign-client";
import { CampaignStatusBadge, formatDateTime } from "./campaign-format";
import { ReportChart } from "./report-chart";
import { CHART_LIMIT, revenueRows } from "./report-chart-data";
import { fetchCampaignReports, type CampaignReport } from "./report-client";
import { accountingUse, formatMoney, formatRoi } from "./report-format";
import { reportTexts as texts } from "./report-texts";
import { useRefetchOnVisible } from "./use-refetch-on-visible";

type ListState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "forbidden" }
  | { status: "ready"; reports: CampaignReport[] };

const LIST_PATH = "/marketing/reports";

export const reportHref = (campaignId: string) =>
  `/marketing/reports/${encodeURIComponent(campaignId)}`;

/** MAR-28 AC1: every campaign with its key numbers, newest first as the API sends them. */
export function ReportListScreen() {
  const router = useRouter();
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState<ListState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    fetchCampaignReports().then((result) => {
      if (cancelled) return;
      if (result.ok) setState({ status: "ready", reports: result.data });
      else if (result.error.kind === "unauthorized")
        router.push(loginUrl(LIST_PATH));
      else if (result.error.kind === "forbidden")
        setState({ status: "forbidden" });
      else setState({ status: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [reloadKey, router]);

  // Numbers change when orders arrive, so a returning tab shows fresh ones.
  useRefetchOnVisible(
    () => setReloadKey((key) => key + 1),
    state.status === "ready",
  );

  function retry() {
    setState({ status: "loading" });
    setReloadKey((key) => key + 1);
  }

  const chartRows = state.status === "ready" ? revenueRows(state.reports) : [];
  const message =
    state.status === "forbidden"
      ? { kind: "error" as const, text: texts.forbidden }
      : state.status === "error"
        ? { kind: "error" as const, text: texts.unavailable }
        : null;

  return (
    <section
      className={cn(
        pageText,
        "mx-auto flex w-full max-w-[1200px] flex-col gap-[var(--space-3)] p-[var(--space-4)]",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-[var(--space-2)]">
        <h1 className={pageHeading}>{texts.heading}</h1>
        {state.status === "ready" && state.reports.length > 0 ? (
          <a
            className={cn(
              secondaryButton,
              "inline-flex items-center no-underline",
            )}
            download
            href="/api/v1/marketing/campaigns/reports/export"
          >
            Export CSV
          </a>
        ) : null}
      </div>
      {state.status === "forbidden" ? null : <p>{texts.intro}</p>}

      <MessageBox message={message}>
        {state.status === "error" ? (
          <Button className={secondaryButton} onClick={retry} type="button">
            Try again
          </Button>
        ) : null}
      </MessageBox>

      {state.status === "loading" ? <p>{texts.loading}</p> : null}
      {state.status === "ready" && state.reports.length === 0 ? (
        <p>{texts.empty}</p>
      ) : null}

      {chartRows.length > 0 ? (
        <ReportChart
          note={texts.chart.revenueNote(CHART_LIMIT)}
          rows={chartRows}
          series={[texts.stat.netRevenue, texts.stat.cost]}
          title={texts.chart.revenue}
        />
      ) : null}

      {state.status === "ready" && state.reports.length > 0 ? (
        <Table className="text-[length:var(--font-size-body)]">
          <TableHeader>
            <TableRow className="border-[var(--color-border)] hover:bg-transparent">
              {texts.columns.map((title, index) => (
                <TableHead
                  className={cn(
                    "px-[var(--space-2)] font-semibold whitespace-normal text-[var(--color-text)]",
                    index >= 3 && "text-right",
                  )}
                  key={title}
                  scope="col"
                >
                  {title}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {state.reports.map((report) => (
              <TableRow
                className="cursor-pointer border-[var(--color-border)] hover:bg-[var(--color-surface)]"
                key={report.campaignId}
                onClick={() => router.push(reportHref(report.campaignId))}
              >
                <TableCell className="px-[var(--space-2)] font-semibold">
                  <Link
                    className="text-[var(--color-primary)] underline-offset-2 hover:underline"
                    href={reportHref(report.campaignId)}
                    onClick={(event) => event.stopPropagation()}
                  >
                    {report.name}
                  </Link>
                </TableCell>
                <TableCell className="px-[var(--space-2)]">
                  <CampaignStatusBadge status={report.status} />
                </TableCell>
                <TableCell className="px-[var(--space-2)] whitespace-normal">
                  {formatDateTime(report.sentAt, texts.notSent)}
                </TableCell>
                <TableCell className="px-[var(--space-2)] text-right tabular-nums">
                  {report.emailsSent}
                </TableCell>
                <TableCell className="px-[var(--space-2)] text-right tabular-nums">
                  {report.opens}
                </TableCell>
                <TableCell className="px-[var(--space-2)] text-right tabular-nums">
                  {report.clicks}
                </TableCell>
                <TableCell className="px-[var(--space-2)] text-right tabular-nums">
                  {report.orders}
                </TableCell>
                <TableCell className="px-[var(--space-2)] text-right tabular-nums">
                  {formatMoney(report.revenue, report.currency)}
                </TableCell>
                <TableCell className="px-[var(--space-2)] text-right tabular-nums">
                  {formatRoi(report.roiPercent)}
                </TableCell>
                <TableCell className="px-[var(--space-2)] text-right whitespace-normal">
                  {accountingUse(report)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : null}
    </section>
  );
}
