import { ExperimentsScreen } from "@/features/marketing/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "A/B experiments · Marketing" };

export default function MarketingExperimentsPage() {
  return <ExperimentsScreen />;
}
