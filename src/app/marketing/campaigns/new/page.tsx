import { Suspense } from "react";
import { NewCampaignScreen } from "@/features/marketing";

export const metadata = { title: "New campaign · Marketing" };

export default function Page() {
  return (
    <main className="px-5 py-8 sm:px-8 md:px-10">
      <Suspense fallback={<p>Loading …</p>}>
        <NewCampaignScreen />
      </Suspense>
    </main>
  );
}
