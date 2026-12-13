import { Suspense } from "react";
import { SubscriberListScreen } from "@/features/marketing";

export const metadata = { title: "Subscribers · Marketing" };

export default function Page() {
  return (
    <main className="px-5 py-8 sm:px-8 md:px-10">
      <Suspense fallback={<p>Loading …</p>}>
        <SubscriberListScreen />
      </Suspense>
    </main>
  );
}
