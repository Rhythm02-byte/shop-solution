import type { CampaignReport } from "./report-client";
import { formatMoney, formatRoi } from "./report-format";

export type ChartBar = { series: number; value: number; label: string };
export type ChartRow = {
  key: string;
  name: string;
  bars: ChartBar[];
  /** Shown on hover and keyboard focus. */
  details: string[];
};

/** More campaigns than this make the chart unreadable; the table below lists all of them. */
export const CHART_LIMIT = 8;

/** Net revenue next to cost, for the newest sent campaigns (the API sends newest first). */
export function revenueRows(reports: CampaignReport[]): ChartRow[] {
  return reports
    .filter((report) => report.status === "sent")
    .slice(0, CHART_LIMIT)
    .map((report) => ({
      key: report.campaignId,
      name: report.name,
      bars: [
        {
          series: 0,
          value: report.netRevenue,
          label: formatMoney(report.netRevenue, report.currency),
        },
        {
          series: 1,
          value: report.cost ?? 0,
          label:
            report.cost === null
              ? "No cost entered"
              : formatMoney(report.cost, report.currency),
        },
      ],
      details: [
        `ROI ${formatRoi(report.roiPercent)}`,
        `${report.orders} ${report.orders === 1 ? "order" : "orders"}`,
      ],
    }));
}

/** How far one campaign's emails got. Every step counts people or emails, never repeat clicks. */
export function responseRows(report: CampaignReport): ChartRow[] {
  const share = (value: number) =>
    report.emailsSent
      ? `${((value / report.emailsSent) * 100).toFixed(1)} % of emails sent`
      : "No emails sent";
  return (
    [
      ["Emails sent", report.emailsSent],
      ["Opened", report.opens],
      ["Clicked", report.uniqueClicks],
    ] as const
  ).map(([name, value]) => ({
    key: name,
    name,
    bars: [{ series: 0, value, label: String(value) }],
    details: [share(value)],
  }));
}

/** Bar length in percent of the longest bar. */
export function barWidth(value: number, rows: ChartRow[]) {
  const max = Math.max(0, ...rows.flatMap((r) => r.bars.map((b) => b.value)));
  return max > 0 ? (Math.max(0, value) / max) * 100 : 0;
}
