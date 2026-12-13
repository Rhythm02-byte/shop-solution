import { OutboxScreen } from "@/features/marketing/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Outbox · Marketing" };

export default function MarketingOutboxPage() {
  return <OutboxScreen />;
}
