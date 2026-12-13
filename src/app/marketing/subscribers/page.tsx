import { SubscribersScreen } from "@/features/marketing/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Subscribers · Marketing" };

export default async function MarketingSubscribersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <SubscribersScreen searchParams={await searchParams} />;
}
