import { ReportsScreen } from "@/features/marketing/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Campaign reports · Marketing" };

export default function MarketingReportsPage() {
  return <ReportsScreen />;
}
