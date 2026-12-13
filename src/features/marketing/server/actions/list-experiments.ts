import "server-only";

import { db } from "@/server/db";
import { ok } from "../../utils/http";
import { asManager } from "./api-handlers";

/** Every experiment, newest first, with visitors and conversions per variant. */
export async function listExperiments() {
  const [experiments, counts] = await Promise.all([
    db.marketingExperiment.findMany({ orderBy: { createdAt: "desc" } }),
    db.marketingExperimentVisitor.groupBy({
      by: ["experimentId", "variant"],
      _count: { _all: true, convertedAt: true },
    }),
  ]);
  return experiments.map((experiment) => ({
    ...experiment,
    results: (["A", "B"] as const).map((variant) => {
      const row = counts.find(
        (c) => c.experimentId === experiment.id && c.variant === variant,
      );
      const visitors = row?._count._all ?? 0;
      const conversions = row?._count.convertedAt ?? 0;
      return {
        variant,
        visitors,
        conversions,
        conversionRate: visitors ? conversions / visitors : 0,
      };
    }),
  }));
}

// GET /experiments
export function listExperimentsHandler(request: Request) {
  return asManager(request, "promotions:read", async () =>
    ok(await listExperiments()),
  );
}
