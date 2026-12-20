import { ProjectHeader } from "@/shared/components/project-header";
import { AccountNav } from "@/features/admin-identity";
import { connection } from "next/server";

export const metadata = { title: "Newsletter signup demo" };

export default async function NewsletterDemoPage() {
  await connection();
  const base = (process.env.BETTER_AUTH_URL ?? "http://localhost:3000").replace(
    /\/$/,
    "",
  );
  const snippet =
    '<iframe src="' +
    base +
    '/newsletter/signup" title="Newsletter signup" width="100%" height="300" style="border:0"></iframe>';
  return (
    <>
      <ProjectHeader account={<AccountNav />} />
      <main className="mx-auto grid max-w-3xl gap-5 p-6">
        <h1 className="text-2xl font-semibold">Newsletter form for the shop</h1>
        <iframe
          className="h-[300px] w-full rounded-lg border border-border bg-card"
          src="/newsletter/signup"
          title="Newsletter signup"
        />
        <section className="grid gap-2">
          <h2 className="font-semibold">Paste this into a shop page</h2>
          <pre className="whitespace-pre-wrap break-all rounded-lg border border-border bg-card p-4 text-sm">
            <code>{snippet}</code>
          </pre>
        </section>
      </main>
    </>
  );
}
