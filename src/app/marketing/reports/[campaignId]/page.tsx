import { Suspense } from "react";
import { ReportDetailScreen } from "@/features/marketing";

export const metadata = { title: "Campaign report · Marketing" };

export default function Page() {
  return (
    <main className="px-5 py-8 sm:px-8 md:px-10">
      <Suspense fallback={<p>Loading …</p>}>
        <ReportDetailScreen />
      </Suspense>
    </main>
  );
}
