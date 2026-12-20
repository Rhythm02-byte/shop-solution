// Run as a separate Node process next to the development app (see Marketing README).
// A standalone worker also works for a long-running deployment; serverless deployments
// call the authenticated scheduling endpoint instead.
import { setTimeout } from "node:timers/promises";
import { db } from "@/server/db";
import { sendDueCampaigns } from "./actions/send-due-campaigns";

if (!process.env.DATABASE_URL)
  throw new Error("DATABASE_URL is required for the Marketing worker.");

const stop = new AbortController();
process.once("SIGINT", () => stop.abort());
process.once("SIGTERM", () => stop.abort());

try {
  while (!stop.signal.aborted) {
    try {
      await sendDueCampaigns();
    } catch (error) {
      console.error("[marketing] Scheduled campaign poll failed", error);
    }
    await setTimeout(1000, undefined, { signal: stop.signal }).catch(
      (error: unknown) => {
        if (!stop.signal.aborted) throw error;
      },
    );
  }
} finally {
  await db.$disconnect();
}
