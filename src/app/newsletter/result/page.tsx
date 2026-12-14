import { NewsletterResult } from "@/features/marketing/server";

export const metadata = { title: "Newsletter" };

export default async function NewsletterResultPage(props: {
  searchParams: Promise<{ outcome?: string | string[] }>;
}) {
  const { outcome } = await props.searchParams;
  return <NewsletterResult outcome={outcome} />;
}
