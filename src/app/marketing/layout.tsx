import { AccountNav } from "@/features/admin-identity";
import { OfficeShell } from "@/features/marketing";
import { ProjectHeader } from "@/shared/components/project-header";

export default function MarketingLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <ProjectHeader account={<AccountNav />} />
      <OfficeShell>{children}</OfficeShell>
    </>
  );
}
