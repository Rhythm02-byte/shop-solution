import { connection } from "next/server";
import { notFound } from "next/navigation";
import { DemoCheckout } from "@/features/marketing";

export const metadata = { title: "Marketing demo checkout" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ mkt?: string }>;
}) {
  await connection();
  const flag = process.env.DEMO_CHECKOUT_ENABLED?.trim().toLowerCase();
  if (
    flag === "false" ||
    flag === "0" ||
    (process.env.NODE_ENV === "production" && flag !== "true" && flag !== "1")
  )
    notFound();
  const { mkt } = await searchParams;
  return <DemoCheckout initialToken={typeof mkt === "string" ? mkt : ""} />;
}
