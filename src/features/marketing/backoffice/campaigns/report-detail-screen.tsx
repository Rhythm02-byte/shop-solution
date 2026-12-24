"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button } from "../ui/button";
import {
  pageHeading,
  pageText,
  secondaryButton,
} from "../shared/token-classes";
import { MessageBox } from "../discounts/message-box";
import { cn } from "@/shared/utils/cn";
import { CampaignCostForm } from "./campaign-cost-form";
import { loginUrl, type ApiFailure } from "./campaign-client";
import { CampaignStatusBadge, formatDateTime } from "./campaign-format";
import { ReportChart } from "./report-chart";
import { responseRows } from "./report-chart-data";
import { fetchCampaignReport, type CampaignReport } from "./report-client";
import { accountingLabel, formatMoney, formatRoi } from "./report-format";
import { reportTexts as texts } from "./report-texts";
import { useRefetchOnVisible } from "./use-refetch-on-visible";

type ScreenState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "forbidden" }
  | { status: "not_found" }
  | { status: "ready"; report: CampaignReport };

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)] p-[var(--space-3)]">
      <dt className="text-sm text-[var(--color-muted)]">{label}</dt>
      <dd className="mt-[var(--space-1)] text-2xl font-semibold tabular-nums">
        {value}
      </dd>
    </div>
  );
}

/** MAR-28 AC2: one campaign's numbers: sent, clicks, orders, revenue (plus discount given). */
export function ReportDetailScreen() {
  const router = useRouter();
  const { campaignId } = useParams<{ campaignId: string }>();
  const ownPath = `/marketing/reports/${campaignId}`;
  const [state, setState] = useState<ScreenState>({ status: "loading" });

  const handleFailure = useCallback(
    (error: ApiFailure) => {
      if (error.kind === "unauthorized") router.push(loginUrl(ownPath));
      else if (error.kind === "forbidden") setState({ status: "forbidden" });
      else if (error.kind === "not_found") setState({ status: "not_found" });
      else setState({ status: "error" });
    },
    [router, ownPath],
  );

  const load = useCallback(async () => {
    const result = await fetchCampaignReport(campaignId);
    if (result.ok) setState({ status: "ready", report: result.data });
    else handleFailure(result.error);
  }, [campaignId, handleFailure]);

  useEffect(() => {
    let cancelled = false;
    fetchCampaignReport(campaignId).then((result) => {
      if (cancelled) return;
      if (result.ok) setState({ status: "ready", report: result.data });
      else handleFailure(result.error);
    });
    return () => {
      cancelled = true;
    };
  }, [campaignId, handleFailure]);

  useRefetchOnVisible(() => void load(), state.status === "ready");

  const report = state.status === "ready" ? state.report : null;
  const message =
    state.status === "forbidden"
      ? { kind: "error" as const, text: texts.forbidden }
      : state.status === "not_found"
        ? { kind: "error" as const, text: texts.notFound }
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
      <Link
        className="text-sm text-[var(--color-primary)] underline-offset-2 hover:underline"
        href="/marketing/reports"
      >
        ← All reports
      </Link>
      <div className="flex flex-wrap items-center gap-[var(--space-2)]">
        <h1 className={pageHeading}>{report ? report.name : texts.heading}</h1>
        {report ? <CampaignStatusBadge status={report.status} /> : null}
      </div>

      <MessageBox message={message}>
        {state.status === "error" ? (
          <Button
            className={secondaryButton}
            onClick={() => {
              setState({ status: "loading" });
              void load();
            }}
            type="button"
          >
            Try again
          </Button>
        ) : null}
      </MessageBox>

      {state.status === "loading" ? <p>{texts.loadingOne}</p> : null}

      {report ? (
        <>
          <p>
            Sent: {formatDateTime(report.sentAt, texts.notSent)} ·{" "}
            <Link
              className="text-[var(--color-primary)] underline-offset-2 hover:underline"
              href={`/marketing/campaigns/${encodeURIComponent(report.campaignId)}`}
            >
              Open campaign
            </Link>
          </p>
          {report.status === "sent" ? null : <p>{texts.draftNote}</p>}
          <dl className="grid grid-cols-2 gap-[var(--space-3)] md:grid-cols-3">
            <Stat label={texts.stat.emailsSent} value={report.emailsSent} />
            <Stat label="Opens (unique emails)" value={report.opens} />
            <Stat label={texts.stat.clicks} value={report.clicks} />
            <Stat label={texts.stat.uniqueClicks} value={report.uniqueClicks} />
            <Stat label={texts.stat.orders} value={report.orders} />
            <Stat
              label={texts.stat.revenue}
              value={formatMoney(report.revenue, report.currency)}
            />
            <Stat
              label={texts.stat.discountGiven}
              value={formatMoney(report.discountGiven, report.currency)}
            />
          </dl>
          <p className="text-sm">
            {texts.intro} {texts.uniqueClicksNote}
          </p>
          {report.emailsSent > 0 ? (
            <ReportChart
              note={texts.chart.responseNote}
              rows={responseRows(report)}
              series={[texts.chart.response]}
              title={texts.chart.response}
            />
          ) : null}
          <h2 className="text-lg font-semibold">{texts.roiHeading}</h2>
          <dl className="grid grid-cols-2 gap-[var(--space-3)] md:grid-cols-4">
            <Stat
              label={texts.stat.refunds}
              value={formatMoney(report.refunds, report.currency)}
            />
            <Stat
              label={texts.stat.netRevenue}
              value={formatMoney(report.netRevenue, report.currency)}
            />
            <Stat
              label={texts.stat.cost}
              value={
                report.cost === null
                  ? texts.noCost
                  : formatMoney(report.cost, report.currency)
              }
            />
            <Stat label={texts.stat.roi} value={formatRoi(report.roiPercent)} />
          </dl>
          <p className="border-l-4 border-[var(--color-primary)] bg-[var(--color-surface)] p-[var(--space-3)]">
            {accountingLabel(report)}
          </p>
          <CampaignCostForm
            key={report.campaignId}
            onFailure={handleFailure}
            onSaved={(saved) => setState({ status: "ready", report: saved })}
            report={report}
          />
          <p className="text-sm">{texts.roiNote}</p>
        </>
      ) : null}
    </section>
  );
}
