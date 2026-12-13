import "server-only";

import { Card, CardContent } from "@/shared/components/ui/card";
import { listCampaignReports } from "../server/actions/list-campaign-reports";
import { MarketingPage } from "./marketing-page";

const HEADINGS = [
  "Campaign",
  "Emails",
  "Clicks",
  "People who clicked",
  "Orders",
  "Revenue (EUR)",
  "Discount (EUR)",
];

export function ReportsScreen() {
  return (
    <MarketingPage
      title="Campaign reports"
      description="What each campaign brought in. Cancelled orders are left out."
    >
      {() => <Reports />}
    </MarketingPage>
  );
}

async function Reports() {
  const reports = await listCampaignReports();
  if (reports.length === 0)
    return <p className="text-muted-foreground">No campaigns yet.</p>;
  return (
    <Card>
      <CardContent
        role="region"
        aria-label="Campaign reports table"
        tabIndex={0}
        className="overflow-x-auto p-6"
      >
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b text-muted-foreground">
            <tr>
              {HEADINGS.map((heading) => (
                <th key={heading} scope="col" className="py-2 pr-4 font-medium">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {reports.map((r) => (
              <tr key={r.campaignId} className="border-b last:border-0">
                <th scope="row" className="py-2 pr-4 font-medium">
                  {r.name}
                </th>
                <td className="py-2 pr-4">{r.emails}</td>
                <td className="py-2 pr-4">{r.clicks}</td>
                <td className="py-2 pr-4">{r.uniqueClickers}</td>
                <td className="py-2 pr-4">{r.orders}</td>
                <td className="py-2 pr-4">{r.revenue.toFixed(2)}</td>
                <td className="py-2 pr-4">{r.discount.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
