import { ExperimentDemo } from "@/features/marketing/server";

export const metadata = { title: "Demo product · Marketing experiment" };

export default async function ExperimentDemoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <ExperimentDemo experimentId={(await params).id} />;
}
