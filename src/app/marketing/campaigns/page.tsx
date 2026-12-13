import { CampaignsScreen } from "@/features/marketing/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Campaigns · Marketing" };

export default function MarketingCampaignsPage() {
  return <CampaignsScreen />;
}
