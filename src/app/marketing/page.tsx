import { OverviewScreen } from "@/features/marketing";

export const metadata = { title: "Overview · Marketing" };

export default function Page() {
  return (
    <main className="px-5 py-8 sm:px-8 md:px-10">
      <OverviewScreen />
    </main>
  );
}
