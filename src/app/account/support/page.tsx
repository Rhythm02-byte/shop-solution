import { OwnSupportWorkspace } from "@/features/crm/server";

export default async function AccountSupportPage({
  searchParams,
}: {
  searchParams: Promise<{
    reportType?: string | string[];
    attemptId?: string | string[];
  }>;
}) {
  const { reportType, attemptId } = await searchParams;
  return <OwnSupportWorkspace reportType={reportType} attemptId={attemptId} />;
}
