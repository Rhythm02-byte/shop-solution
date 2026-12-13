import { Suspense } from "react";
import { ReportListScreen } from "@/features/marketing";

export const metadata = { title: "Campaign reports · Marketing" };

export default function Page() {
  return (
    <main className="px-5 py-8 sm:px-8 md:px-10">
      <Suspense fallback={<p>Loading …</p>}>
        <ReportListScreen />
      </Suspense>
    </main>
  );
}
