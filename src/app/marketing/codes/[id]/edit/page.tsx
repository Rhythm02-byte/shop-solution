import { EditCodeScreen } from "@/features/marketing";

export const metadata = { title: "Edit code · Marketing" };

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <main className="px-5 py-8 sm:px-8 md:px-10">
      <EditCodeScreen id={id} />
    </main>
  );
}
