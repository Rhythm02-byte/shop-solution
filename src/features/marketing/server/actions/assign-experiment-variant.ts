import "server-only";

import { checkPublicRateLimit } from "./check-public-rate-limit";

import { db } from "@/server/db";
import {
  experimentIdSchema,
  visitorSchema,
} from "../../schemas/experiment.schema";
import { assignVariant } from "../../utils/assign-variant";
import { fail, invalidInput, ok } from "../../utils/http";

/** The visitor's variant. The first call records that they saw it. */
export async function assignExperimentVariant(
  experimentId: string,
  visitorId: string,
) {
  const experiment = await db.marketingExperiment.findUnique({
    where: { id: experimentId },
  });
  if (!experiment) return null;
  const { variant } = await db.marketingExperimentVisitor.upsert({
    where: { experimentId_visitorId: { experimentId, visitorId } },
    create: {
      experimentId,
      visitorId,
      variant: assignVariant(experimentId, visitorId, experiment.percentA),
    },
    update: {},
  });
  return {
    experimentId,
    variant,
    text: variant === "A" ? experiment.variantA : experiment.variantB,
  };
}

// GET /experiments/{id}/assignment?visitorId= (public: a shop page asks for its visitor)
export async function assignExperimentVariantHandler(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const limited = await checkPublicRateLimit(request, "assignment");
  if (limited) return limited;
  const id = experimentIdSchema.safeParse((await context.params).id);
  const input = visitorSchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!input.success) return invalidInput(input.error);
  const assignment =
    id.success &&
    (await assignExperimentVariant(id.data, input.data.visitorId));
  return assignment
    ? ok(assignment)
    : fail(404, "experiment_not_found", "Experiment not found.");
}
