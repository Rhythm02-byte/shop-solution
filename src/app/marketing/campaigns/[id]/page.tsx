import { CampaignScreen } from "@/features/marketing/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Campaign · Marketing" };

export default async function MarketingCampaignPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <CampaignScreen id={(await params).id} />;
}
